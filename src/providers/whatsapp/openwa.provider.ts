import { Injectable, NotImplementedException } from '@nestjs/common';
import { EngineRegistry } from '../../engine/engine-registry.service';
import { EngineStatus } from '../../engine/interfaces/whatsapp-engine.interface';
import type { WhatsAppProvider, WhatsAppProviderContext, WhatsAppProviderHealth } from './whatsapp-provider.interface';
import type { Contact, ContactCard, IncomingMessage, LocationInput, MediaInput, MessageResult } from '../../engine/interfaces/whatsapp-engine.interface';

/** Adapter from the SaaS provider port to the current in-process OpenWA engine. */
@Injectable()
export class OpenWAProvider implements WhatsAppProvider {
  constructor(private readonly engines: EngineRegistry) {}

  private engine(ctx: WhatsAppProviderContext) { return this.engines.require(ctx.sessionId); }
  async checkConnection(ctx: WhatsAppProviderContext): Promise<WhatsAppProviderHealth> {
    const engine = this.engine(ctx);
    const live = engine.probeLiveness ? await engine.probeLiveness() : engine.getStatus() === EngineStatus.READY;
    return { ok: live, status: engine.getStatus(), details: { phoneNumber: engine.getPhoneNumber() } };
  }
  sendText(ctx: WhatsAppProviderContext, chatId: string, text: string, mentions?: string[]): Promise<MessageResult> { return this.engine(ctx).sendTextMessage(chatId, text, mentions); }
  sendImage(ctx: WhatsAppProviderContext, chatId: string, media: MediaInput): Promise<MessageResult> { return this.engine(ctx).sendImageMessage(chatId, media); }
  sendDocument(ctx: WhatsAppProviderContext, chatId: string, media: MediaInput): Promise<MessageResult> { return this.engine(ctx).sendDocumentMessage(chatId, media); }
  sendAudio(ctx: WhatsAppProviderContext, chatId: string, media: MediaInput): Promise<MessageResult> { return this.engine(ctx).sendAudioMessage(chatId, media); }
  sendVideo(ctx: WhatsAppProviderContext, chatId: string, media: MediaInput): Promise<MessageResult> { return this.engine(ctx).sendVideoMessage(chatId, media); }
  sendLocation(ctx: WhatsAppProviderContext, chatId: string, location: LocationInput): Promise<MessageResult> { return this.engine(ctx).sendLocationMessage(chatId, location); }
  sendContact(ctx: WhatsAppProviderContext, chatId: string, contact: ContactCard): Promise<MessageResult> { return this.engine(ctx).sendContactMessage(chatId, contact); }
  reactToMessage(ctx: WhatsAppProviderContext, chatId: string, messageId: string, emoji: string): Promise<void> { return this.engine(ctx).reactToMessage(chatId, messageId, emoji); }
  markAsRead(ctx: WhatsAppProviderContext, chatId: string): Promise<boolean> { return this.engine(ctx).sendSeen(chatId); }
  getConversation(ctx: WhatsAppProviderContext, chatId: string, limit?: number): Promise<IncomingMessage[]> { return this.engine(ctx).getChatHistory(chatId, limit); }
  getContacts(ctx: WhatsAppProviderContext): Promise<Contact[]> { return this.engine(ctx).getContacts(); }
  getContact(ctx: WhatsAppProviderContext, contactId: string): Promise<Contact | null> { return this.engine(ctx).getContactById(contactId); }
  sendTemplate(): Promise<MessageResult> { throw new NotImplementedException('OpenWA does not provide provider-managed templates'); }
}
