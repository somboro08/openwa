import type { Contact, ContactCard, IncomingMessage, LocationInput, MediaInput, MessageResult } from '../../engine/interfaces/whatsapp-engine.interface';

export const WHATSAPP_PROVIDER = Symbol('WHATSAPP_PROVIDER');

export interface WhatsAppProviderContext {
  sessionId: string;
  /** Resolved by a credential service; never persisted in this context or logged. */
  providerAccountId?: string;
  accessToken?: string;
  apiVersion?: string;
}

export interface WhatsAppProviderHealth {
  ok: boolean;
  status: string;
  details?: Record<string, unknown>;
}

/** Application-level WhatsApp port. Business modules must depend on this contract, never on an engine library. */
export interface WhatsAppProvider {
  checkConnection(ctx: WhatsAppProviderContext): Promise<WhatsAppProviderHealth>;
  sendText(ctx: WhatsAppProviderContext, chatId: string, text: string, mentions?: string[]): Promise<MessageResult>;
  sendImage(ctx: WhatsAppProviderContext, chatId: string, media: MediaInput): Promise<MessageResult>;
  sendDocument(ctx: WhatsAppProviderContext, chatId: string, media: MediaInput): Promise<MessageResult>;
  sendAudio(ctx: WhatsAppProviderContext, chatId: string, media: MediaInput): Promise<MessageResult>;
  sendVideo(ctx: WhatsAppProviderContext, chatId: string, media: MediaInput): Promise<MessageResult>;
  sendLocation(ctx: WhatsAppProviderContext, chatId: string, location: LocationInput): Promise<MessageResult>;
  sendContact(ctx: WhatsAppProviderContext, chatId: string, contact: ContactCard): Promise<MessageResult>;
  reactToMessage(ctx: WhatsAppProviderContext, chatId: string, messageId: string, emoji: string): Promise<void>;
  markAsRead(ctx: WhatsAppProviderContext, chatId: string): Promise<boolean>;
  getConversation(ctx: WhatsAppProviderContext, chatId: string, limit?: number): Promise<IncomingMessage[]>;
  getContacts(ctx: WhatsAppProviderContext): Promise<Contact[]>;
  getContact(ctx: WhatsAppProviderContext, contactId: string): Promise<Contact | null>;
  sendTemplate(ctx: WhatsAppProviderContext, chatId: string, templateName: string, parameters?: string[]): Promise<MessageResult>;
}
