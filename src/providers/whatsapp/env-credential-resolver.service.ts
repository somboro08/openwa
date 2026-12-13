import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { WhatsAppCredentialResolver } from './credential-resolver.interface';

/** Prototype resolver. Production can replace this with a Vault/KMS implementation. */
@Injectable()
export class EnvWhatsAppCredentialResolver implements WhatsAppCredentialResolver {
  async resolve(reference: string): Promise<string> {
    const match = /^env:([A-Z][A-Z0-9_]*)$/.exec(reference);
    if (!match) throw new UnauthorizedException('Invalid WhatsApp credentials reference');

    const value = process.env[match[1]];
    if (!value) throw new UnauthorizedException('WhatsApp credentials are not configured');
    return value;
  }
}
