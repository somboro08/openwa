import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getTenantContext } from '../../common/services/request-context';
import { Session } from '../session/entities/session.entity';
import { CreateWhatsappAccountDto, UpdateWhatsappAccountDto } from './dto/whatsapp-account.dto';
import { WhatsappAccount } from './entities/whatsapp-account.entity';
import { WhatsAppProviderFactory } from '../../providers/whatsapp/whatsapp-provider.factory';

@Injectable()
export class WhatsappAccountService {
  constructor(
    @InjectRepository(WhatsappAccount, 'data') private readonly accounts: Repository<WhatsappAccount>,
    @InjectRepository(Session, 'data') private readonly sessions: Repository<Session>,
    private readonly providers: WhatsAppProviderFactory,
  ) {}

  async findAll(): Promise<unknown[]> {
    const tenantId = this.tenantId();
    const rows = await this.accounts.find({ where: { tenantId }, order: { createdAt: 'DESC' } });
    return rows.map(row => this.publicView(row));
  }

  async findOne(id: string): Promise<unknown> {
    const row = await this.findOwned(id);
    return this.publicView(row);
  }

  async create(dto: CreateWhatsappAccountDto): Promise<unknown> {
    const tenantId = this.tenantId();
    await this.assertSession(dto.sessionId, tenantId);
    const row = this.accounts.create({
      tenantId,
      provider: dto.provider,
      providerAccountId: dto.providerAccountId,
      providerPhoneId: dto.providerPhoneId ?? null,
      phoneNumber: dto.phoneNumber ?? null,
      displayName: dto.displayName ?? null,
      credentialsReference: dto.credentialsReference,
      sessionId: dto.sessionId ?? null,
      metadata: dto.metadata ?? null,
      status: 'pending',
      webhookReference: null,
      lastSeenAt: null,
    });
    return this.publicView(await this.accounts.save(row));
  }

  async update(id: string, dto: UpdateWhatsappAccountDto): Promise<unknown> {
    const row = await this.findOwned(id);
    await this.assertSession(dto.sessionId ?? undefined, row.tenantId);
    if (dto.status !== undefined) {
      if (!['pending', 'connected', 'disconnected', 'error', 'disabled'].includes(dto.status)) {
        throw new BadRequestException('Invalid WhatsApp account status');
      }
      if (dto.status === 'connected') {
        throw new BadRequestException('Use the test endpoint to activate a WhatsApp account');
      }
      row.status = dto.status;
    }
    if (dto.displayName !== undefined) row.displayName = dto.displayName;
    if (dto.sessionId !== undefined) row.sessionId = dto.sessionId;
    if (dto.metadata !== undefined) row.metadata = dto.metadata;
    return this.publicView(await this.accounts.save(row));
  }

  async testConnection(id: string): Promise<Record<string, unknown>> {
    const row = await this.findOwned(id);
    const selected = await this.providers.contextForPersistedAccount(
      row.sessionId ?? '',
      row,
      this.apiVersion(row),
    );
    try {
      const health = await selected.provider.checkConnection(selected.context);
      if (health.ok) row.status = 'connected';
      await this.accounts.save(row);
      return { accountId: row.id, provider: row.provider, ...health };
    } catch (error) {
      row.status = 'error';
      await this.accounts.save(row);
      throw error;
    }
  }

  private async findOwned(id: string): Promise<WhatsappAccount> {
    const row = await this.accounts.findOne({ where: { id, tenantId: this.tenantId() } });
    if (!row) throw new NotFoundException('WhatsApp account not found');
    return row;
  }

  private async assertSession(sessionId: string | undefined, tenantId: string): Promise<void> {
    if (!sessionId) return;
    const session = await this.sessions.findOne({ where: { id: sessionId, tenantId } });
    if (!session) throw new NotFoundException('WhatsApp session not found');
  }

  private tenantId(): string {
    const tenantId = getTenantContext()?.tenantId;
    if (!tenantId) throw new NotFoundException('Tenant context is required');
    return tenantId;
  }

  private publicView(row: WhatsappAccount): Record<string, unknown> {
    return {
      id: row.id,
      tenantId: row.tenantId,
      provider: row.provider,
      providerAccountId: row.providerAccountId,
      providerPhoneId: row.providerPhoneId,
      phoneNumber: row.phoneNumber,
      displayName: row.displayName,
      status: row.status,
      sessionId: row.sessionId,
      hasCredentials: Boolean(row.credentialsReference),
      metadata: row.metadata,
      lastSeenAt: row.lastSeenAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private apiVersion(row: WhatsappAccount): string | undefined {
    const value = row.metadata?.['apiVersion'];
    return typeof value === 'string' && /^v\d+\.\d+$/.test(value) ? value : undefined;
  }
}
