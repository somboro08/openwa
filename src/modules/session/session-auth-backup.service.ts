import { Injectable, OnApplicationBootstrap, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { createReadStream, createWriteStream } from 'fs';
import * as fs from 'fs/promises';
import * as os from 'os';
import * as path from 'path';
import { Readable, Transform } from 'stream';
import { finished, pipeline } from 'stream/promises';
import { createGunzip } from 'zlib';
import { TarArchive } from 'archiver';
import * as tar from 'tar-stream';
import { IsNull, Not, Repository } from 'typeorm';
import { EngineFactory } from '../../engine/engine.factory';
import { StorageService } from '../../common/storage/storage.service';
import { createLogger } from '../../common/services/logger.service';
import { Session } from './entities/session.entity';

const FORMAT_MAGIC = Buffer.from('OWASESS1');
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = FORMAT_MAGIC.length + IV_BYTES + TAG_BYTES;
const DEFAULT_INTERVAL_MS = 5 * 60 * 1000;
// Supabase Storage Free caps individual objects at 50 MB. Keep headroom for S3/API overhead;
// users on another S3 provider can raise SESSION_AUTH_BACKUP_MAX_BYTES as needed.
const DEFAULT_MAX_BYTES = 45 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 100_000;

function positiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function isMissingObject(error: unknown): boolean {
  const value = error as { name?: string; Code?: string; $metadata?: { httpStatusCode?: number } };
  return (
    value?.name === 'NoSuchKey' ||
    value?.name === 'NotFound' ||
    value?.Code === 'NoSuchKey' ||
    value?.$metadata?.httpStatusCode === 404
  );
}

/**
 * Durable, encrypted backups for WhatsApp engine auth directories. Supabase Storage is reached via
 * OpenWA's existing S3-compatible media storage configuration. The encrypted archive is streamed
 * through a temporary file so a Chromium profile is never buffered in the Render Free instance's
 * memory. Backups are versioned by the stable database session UUID and engine type.
 */
@Injectable()
export class SessionAuthBackupService implements OnModuleInit, OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = createLogger('SessionAuthBackupService');
  private readonly enabled: boolean;
  private readonly intervalMs: number;
  private readonly maxBytes: number;
  private readonly engineType: string;
  private readonly encryptionKey: Buffer | null;
  private timer: NodeJS.Timeout | null = null;
  private readonly inFlight = new Map<string, Promise<void>>();

  constructor(
    @InjectRepository(Session, 'data')
    private readonly sessionRepository: Repository<Session>,
    private readonly engineFactory: EngineFactory,
    private readonly storageService: StorageService,
    private readonly configService: ConfigService,
  ) {
    this.enabled = process.env.SESSION_AUTH_BACKUP_ENABLED === 'true';
    this.intervalMs = positiveInt(process.env.SESSION_AUTH_BACKUP_INTERVAL_MS, DEFAULT_INTERVAL_MS);
    this.maxBytes = positiveInt(process.env.SESSION_AUTH_BACKUP_MAX_BYTES, DEFAULT_MAX_BYTES);
    this.engineType = this.configService.get<string>('engine.type') ?? 'whatsapp-web.js';

    const rawKey = process.env.SESSION_AUTH_BACKUP_ENCRYPTION_KEY;
    if (this.enabled && (!rawKey || !/^[a-fA-F0-9]{64}$/.test(rawKey))) {
      throw new Error('SESSION_AUTH_BACKUP_ENCRYPTION_KEY must be 64 hexadecimal characters when session backups are enabled');
    }
    this.encryptionKey = rawKey && /^[a-fA-F0-9]{64}$/.test(rawKey) ? Buffer.from(rawKey, 'hex') : null;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async onModuleInit(): Promise<void> {
    if (!this.enabled) return;
    await this.requireS3();
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.enabled) return;
    this.timer = setInterval(() => {
      void this.backupAuthenticatedSessions();
    }, this.intervalMs);
    this.timer.unref();
    this.logger.log('Encrypted WhatsApp session backups enabled', {
      intervalMs: this.intervalMs,
      engineType: this.engineType,
    });
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Restore authenticated sessions before SessionService's auto-start hook runs. */
  async restoreAuthenticatedSessions(sessions: Session[]): Promise<void> {
    if (!this.enabled || sessions.length === 0) return;
    await this.requireS3();

    for (const session of sessions) {
      if (!session.phone) continue;
      try {
        const authDirectory = path.resolve(this.engineFactory.authDirectoryForSession(session.name));
        if (await this.hasFiles(authDirectory)) continue; // a local copy is newer than its remote snapshot
        const restored = await this.restoreSession(session, authDirectory);
        if (restored) {
          this.logger.log('Restored WhatsApp auth profile from remote storage', {
            action: 'session_auth_restored',
            sessionId: session.id,
            engineType: this.engineType,
          });
        }
      } catch (error) {
        // Fail startup rather than auto-starting a linked account with an empty profile and then
        // overwriting the only remote credentials with a fresh, unpaired browser state.
        this.logger.error(
          'Could not restore WhatsApp auth profile; refusing unsafe auto-start',
          error instanceof Error ? error.message : String(error),
          { action: 'session_auth_restore_failed', sessionId: session.id },
        );
        throw error;
      }
    }
  }

  async backupSessionById(sessionId: string): Promise<void> {
    if (!this.enabled) return;
    try {
      const session = await this.sessionRepository.findOne({ where: { id: sessionId } });
      if (!session?.phone) return;
      await this.backupSession(session);
    } catch (error) {
      this.logger.error(
        'WhatsApp auth backup failed after authentication',
        error instanceof Error ? error.message : String(error),
        { action: 'session_auth_backup_failed', sessionId },
      );
    }
  }

  async backupAuthenticatedSessions(): Promise<void> {
    if (!this.enabled) return;
    const sessions = await this.sessionRepository.find({ where: { phone: Not(IsNull()) } });
    for (const session of sessions) {
      try {
        await this.backupSession(session);
      } catch (error) {
        this.logger.error('WhatsApp auth backup failed', error instanceof Error ? error.message : String(error), {
          action: 'session_auth_backup_failed',
          sessionId: session.id,
        });
      }
    }
  }

  async deleteSessionBackup(sessionId: string): Promise<void> {
    if (!this.enabled) return;
    try {
      await this.requireS3();
      await this.storageService.deleteFile(this.objectKey(sessionId));
    } catch (error) {
      this.logger.error(
        'Could not delete remote WhatsApp auth backup',
        error instanceof Error ? error.message : String(error),
        { action: 'session_auth_backup_delete_failed', sessionId },
      );
    }
  }

  private async backupSession(session: Session): Promise<void> {
    const pending = this.inFlight.get(session.id);
    if (pending) return pending;

    const work = this.performBackup(session).finally(() => {
      if (this.inFlight.get(session.id) === work) this.inFlight.delete(session.id);
    });
    this.inFlight.set(session.id, work);
    return work;
  }

  private async performBackup(session: Session): Promise<void> {
    await this.requireS3();
    const authDirectory = path.resolve(this.engineFactory.authDirectoryForSession(session.name));
    const files = await this.listFiles(authDirectory);
    if (files.length === 0) return;

    let uncompressedBytes = 0;
    for (const file of files) {
      uncompressedBytes += file.size;
      if (uncompressedBytes > this.maxBytes) {
        throw new Error(`Auth profile exceeds SESSION_AUTH_BACKUP_MAX_BYTES (${this.maxBytes} bytes)`);
      }
    }

    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'openwa-auth-backup-'));
    const encryptedPath = path.join(temporaryDirectory, 'session-auth.enc');
    const iv = randomBytes(IV_BYTES);
    try {
      const cipher = createCipheriv('aes-256-gcm', this.requireEncryptionKey(), iv);
      const archive = new TarArchive({ gzip: true, gzipOptions: { level: 1 } });
      const output = createWriteStream(encryptedPath, { mode: 0o600 });
      archive.on('error', error => output.destroy(error));
      cipher.on('error', error => output.destroy(error));
      archive.pipe(cipher).pipe(output);
      for (const file of files) {
        archive.file(file.absolutePath, { name: file.relativePath });
      }
      const outputFinished = finished(output);
      await archive.finalize();
      await outputFinished;

      const encryptedSize = (await fs.stat(encryptedPath)).size;
      if (encryptedSize + HEADER_BYTES > this.maxBytes) {
        throw new Error(`Encrypted auth archive exceeds SESSION_AUTH_BACKUP_MAX_BYTES (${this.maxBytes} bytes)`);
      }
      const header = Buffer.concat([FORMAT_MAGIC, iv, cipher.getAuthTag()]);
      const body = Readable.from(
        (async function* () {
          yield header;
          for await (const chunk of createReadStream(encryptedPath)) yield chunk as Buffer;
        })(),
      );
      await this.storageService.putS3Stream(this.objectKey(session.id), body, encryptedSize + header.length);
      this.logger.log('Saved encrypted WhatsApp auth profile', {
        action: 'session_auth_backed_up',
        sessionId: session.id,
        bytes: encryptedSize + header.length,
        files: files.length,
      });
    } finally {
      await fs.rm(temporaryDirectory, { recursive: true, force: true });
    }
  }

  private async restoreSession(session: Session, authDirectory: string): Promise<boolean> {
    const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'openwa-auth-restore-'));
    const encryptedPath = path.join(temporaryDirectory, 'session-auth.enc');
    const stagingPath = `${authDirectory}.restore-${randomBytes(6).toString('hex')}`;
    try {
      let remote: Readable;
      try {
        remote = await this.storageService.getS3Stream(this.objectKey(session.id));
      } catch (error) {
        if (isMissingObject(error)) return false; // no snapshot yet; this session needs its first QR link
        throw error;
      }

      await pipeline(remote, this.byteLimit(this.maxBytes), createWriteStream(encryptedPath, { mode: 0o600 }));
      await fs.mkdir(path.dirname(authDirectory), { recursive: true });
      await fs.mkdir(stagingPath, { recursive: false, mode: 0o700 });
      await this.decryptAndExtract(encryptedPath, stagingPath);
      if (await this.hasFiles(authDirectory)) {
        await fs.rm(stagingPath, { recursive: true, force: true });
        return true;
      }
      await fs.rm(authDirectory, { recursive: true, force: true });
      await fs.rename(stagingPath, authDirectory);
      return true;
    } finally {
      await fs.rm(stagingPath, { recursive: true, force: true });
      await fs.rm(temporaryDirectory, { recursive: true, force: true });
    }
  }

  private async decryptAndExtract(encryptedPath: string, stagingPath: string): Promise<void> {
    const handle = await fs.open(encryptedPath, 'r');
    const header = Buffer.alloc(HEADER_BYTES);
    try {
      const { bytesRead } = await handle.read(header, 0, HEADER_BYTES, 0);
      if (bytesRead !== HEADER_BYTES || !header.subarray(0, FORMAT_MAGIC.length).equals(FORMAT_MAGIC)) {
        throw new Error('Remote auth archive has an unsupported or incomplete format');
      }
    } finally {
      await handle.close();
    }

    const ivStart = FORMAT_MAGIC.length;
    const tagStart = ivStart + IV_BYTES;
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.requireEncryptionKey(),
      header.subarray(ivStart, tagStart),
    );
    decipher.setAuthTag(header.subarray(tagStart, HEADER_BYTES));
    const gunzip = createGunzip();
    const extract = tar.extract();
    let entryCount = 0;
    let extractedBytes = 0;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const input = createReadStream(encryptedPath, { start: HEADER_BYTES });
      const fail = (error: Error): void => {
        if (settled) return;
        settled = true;
        input.destroy();
        decipher.destroy();
        gunzip.destroy();
        extract.destroy();
        reject(error);
      };
      input.on('error', fail);
      decipher.on('error', fail);
      gunzip.on('error', fail);
      extract.on('error', fail);
      extract.on('finish', () => {
        if (settled) return;
        settled = true;
        resolve();
      });

      extract.on('entry', (headerEntry, stream, next) => {
        if (++entryCount > MAX_ARCHIVE_ENTRIES) {
          stream.resume();
          fail(new Error(`Remote auth archive contains more than ${MAX_ARCHIVE_ENTRIES} entries`));
          return;
        }
        const entryName = headerEntry.name.replace(/\\/g, '/');
        const normalized = path.posix.normalize(entryName);
        if (!entryName || path.posix.isAbsolute(entryName) || normalized === '..' || normalized.startsWith('../')) {
          stream.resume();
          fail(new Error('Remote auth archive contains an unsafe path'));
          return;
        }
        const destination = path.resolve(stagingPath, ...normalized.split('/'));
        if (destination !== stagingPath && !destination.startsWith(`${stagingPath}${path.sep}`)) {
          stream.resume();
          fail(new Error('Remote auth archive path escapes its restore directory'));
          return;
        }

        if (headerEntry.type === 'directory') {
          void fs
            .mkdir(destination, { recursive: true, mode: 0o700 })
            .then(() => {
              stream.resume();
              next();
            })
            .catch(error => fail(error instanceof Error ? error : new Error(String(error))));
          return;
        }
        if (headerEntry.type !== 'file' && headerEntry.type !== 'contiguous-file') {
          stream.resume(); // Never restore links, devices, sockets, or executable archive metadata.
          next();
          return;
        }

        void fs
          .mkdir(path.dirname(destination), { recursive: true, mode: 0o700 })
          .then(async () => {
            const sizeLimit = this.maxBytes;
            const limiter = new Transform({
              transform(chunk: Buffer, _encoding, callback) {
                extractedBytes += chunk.length;
                if (extractedBytes > sizeLimit) {
                  callback(new Error(`Expanded auth archive exceeds SESSION_AUTH_BACKUP_MAX_BYTES (${sizeLimit} bytes)`));
                  return;
                }
                callback(null, chunk);
              },
            });
            await pipeline(stream, limiter, createWriteStream(destination, { flags: 'wx', mode: 0o600 }));
            next();
          })
          .catch(error => fail(error instanceof Error ? error : new Error(String(error))));
      });

      input.pipe(decipher).pipe(gunzip).pipe(extract);
    });
  }

  private async listFiles(root: string): Promise<Array<{ absolutePath: string; relativePath: string; size: number }>> {
    const files: Array<{ absolutePath: string; relativePath: string; size: number }> = [];
    const pending = [''];
    let totalBytes = 0;
    while (pending.length > 0) {
      const relativeDirectory = pending.pop()!;
      const absoluteDirectory = path.join(root, relativeDirectory);
      let entries;
      try {
        entries = await fs.readdir(absoluteDirectory, { withFileTypes: true });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT' && relativeDirectory === '') return [];
        throw error;
      }
      for (const entry of entries) {
        if (entry.name.startsWith('Singleton')) continue; // Chrome's process locks are never portable.
        const relativePath = relativeDirectory ? path.join(relativeDirectory, entry.name) : entry.name;
        const absolutePath = path.join(root, relativePath);
        if (entry.isDirectory()) {
          pending.push(relativePath);
          continue;
        }
        if (!entry.isFile()) continue; // Do not include symlinks, sockets, or device files.
        const stats = await fs.stat(absolutePath);
        totalBytes += stats.size;
        if (totalBytes > this.maxBytes) {
          throw new Error(`Auth profile exceeds SESSION_AUTH_BACKUP_MAX_BYTES (${this.maxBytes} bytes)`);
        }
        files.push({ absolutePath, relativePath: relativePath.split(path.sep).join('/'), size: stats.size });
        if (files.length > MAX_ARCHIVE_ENTRIES) {
          throw new Error(`Auth profile contains more than ${MAX_ARCHIVE_ENTRIES} files`);
        }
      }
    }
    return files;
  }

  private async hasFiles(directory: string): Promise<boolean> {
    try {
      const entries = await fs.readdir(directory);
      return entries.some(name => !name.startsWith('Singleton'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  }

  private async requireS3(): Promise<void> {
    if (this.configService.get<string>('storage.type') !== 's3') {
      throw new Error('SESSION_AUTH_BACKUP_ENABLED requires STORAGE_TYPE=s3');
    }
    if (!(await this.storageService.refreshS3Availability())) {
      throw new Error('S3-compatible storage is unavailable; check the bucket and S3 credentials');
    }
  }

  private objectKey(sessionId: string): string {
    return `session-auth/${sessionId}/${this.engineType}.tar.gz.enc`;
  }

  private requireEncryptionKey(): Buffer {
    if (!this.encryptionKey) throw new Error('Session auth backup encryption is not configured');
    return this.encryptionKey;
  }

  private byteLimit(limit: number): Transform {
    let bytes = 0;
    return new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytes += chunk.length;
        callback(bytes > limit ? new Error(`Remote auth archive exceeds ${limit} bytes`) : null, chunk);
      },
    });
  }
}
