import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getTenantContext } from '../../common/services/request-context';
import { WhatsappAccount } from '../../modules/tenant/entities/whatsapp-account.entity';
import { WhatsAppProviderFactory } from './whatsapp-provider.factory';
import type { MessageResult } from '../../engine/interfaces/whatsapp-engine.interface';

/** Tenant-aware outbound boundary shared by Inbox, AI, workflows and campaigns. */
@Injectable()
export class WhatsAppDispatchService {
  constructor(
    @InjectRepository(WhatsappAccount, 'data')
    private readonly accounts: Repository<WhatsappAccount>,
    private readonly providers: WhatsAppProviderFactory,
  ) {}

  async hasLinkedAccount(tenantId: string, sessionId: string): Promise<boolean> {
    this.assertTenant(tenantId);
    return Boolean(await this.accounts.findOne({ where: { tenantId, sessionId } }));
  }

  async sendText(
    tenantId: string,
    accountId: string,
    sessionId: string,
    chatId: string,
    text: string,
    mentions?: string[],
  ): Promise<MessageResult> {
    this.assertTenant(tenantId);
    const account = await this.accounts.findOne({ where: { id: accountId, tenantId } });
    if (!account) throw new NotFoundException('WhatsApp account not found');
    this.assertConnected(account);

    const selected = await this.providers.contextForAccount(
      sessionId,
      account.provider,
      account.providerPhoneId ?? account.providerAccountId,
      account.credentialsReference,
      this.apiVersion(account),
    );
    return selected.provider.sendText(selected.context, chatId, text, mentions);
  }

  async sendTextForSession(
    tenantId: string,
    sessionId: string,
    chatId: string,
    text: string,
    mentions?: string[],
  ): Promise<MessageResult> {
    this.assertTenant(tenantId);
    const account = await this.accounts.findOne({ where: { tenantId, sessionId } });
    if (!account) throw new NotFoundException('No WhatsApp account is linked to this session');
    return this.sendText(tenantId, account.id, sessionId, chatId, text, mentions);
  }

  async sendTemplate(
    tenantId: string,
    accountId: string,
    sessionId: string,
    chatId: string,
    templateName: string,
    parameters?: string[],
  ): Promise<MessageResult> {
    this.assertTenant(tenantId);
    const account = await this.accounts.findOne({ where: { id: accountId, tenantId } });
    if (!account) throw new NotFoundException('WhatsApp account not found');
    this.assertConnected(account);

    const selected = await this.providers.contextForAccount(
      sessionId,
      account.provider,
      account.providerPhoneId ?? account.providerAccountId,
      account.credentialsReference,
      this.apiVersion(account),
    );
    return selected.provider.sendTemplate(selected.context, chatId, templateName, parameters);
  }

  private assertTenant(tenantId: string): void {
    const current = getTenantContext()?.tenantId;
    if (current && current !== tenantId) throw new NotFoundException('WhatsApp account not found');
  }

  private assertConnected(account: WhatsappAccount): void {
    if (account.status !== 'connected') {
      throw new ConflictException('WhatsApp account must pass the connection test before sending');
    }
  }

  private apiVersion(account: WhatsappAccount): string | undefined {
    const value = account.metadata?.['apiVersion'];
    return typeof value === 'string' && /^v\d+\.\d+$/.test(value) ? value : undefined;
  }
}
