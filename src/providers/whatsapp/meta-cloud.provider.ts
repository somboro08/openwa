import { Injectable, NotImplementedException, UnauthorizedException } from '@nestjs/common';
import type { Contact, ContactCard, IncomingMessage, LocationInput, MediaInput, MessageResult } from '../../engine/interfaces/whatsapp-engine.interface';
import type { WhatsAppProvider, WhatsAppProviderContext, WhatsAppProviderHealth } from './whatsapp-provider.interface';

/** Meta WhatsApp Cloud API adapter. Credentials are supplied by a secret resolver at call time. */
@Injectable()
export class MetaCloudProvider implements WhatsAppProvider {
  private endpoint(ctx: WhatsAppProviderContext, messages = true): string {
    if (!ctx.providerAccountId || !ctx.accessToken) throw new UnauthorizedException('Meta WhatsApp credentials are not configured');
    const resource = encodeURIComponent(ctx.providerAccountId);
    return `https://graph.facebook.com/${ctx.apiVersion ?? 'v23.0'}/${resource}${messages ? '/messages' : ''}`;
  }

  private async post(ctx: WhatsAppProviderContext, payload: Record<string, unknown>): Promise<MessageResult> {
    const response = await fetch(this.endpoint(ctx), {
      method: 'POST',
      headers: { Authorization: `Bearer ${ctx.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json().catch(() => ({}))) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
    if (!response.ok) throw new Error(`Meta WhatsApp request failed (${response.status}): ${body.error?.message ?? 'unknown error'}`);
    const id = body.messages?.[0]?.id;
    if (!id) throw new Error('Meta WhatsApp response did not include a message id');
    return { id, timestamp: Math.floor(Date.now() / 1000) };
  }

  async checkConnection(ctx: WhatsAppProviderContext): Promise<WhatsAppProviderHealth> {
    const response = await fetch(this.endpoint(ctx, false), {
      method: 'GET',
      headers: { Authorization: `Bearer ${ctx.accessToken}` },
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json().catch(() => ({}))) as {
      id?: string;
      display_phone_number?: string;
      verified_name?: string;
      error?: { message?: string };
    };
    if (!response.ok) {
      throw new Error(`Meta WhatsApp connection check failed (${response.status}): ${body.error?.message ?? 'unknown error'}`);
    }
    return {
      ok: true,
      status: 'connected',
      details: {
        providerAccountId: body.id,
        displayPhoneNumber: body.display_phone_number,
        verifiedName: body.verified_name,
      },
    };
  }

  sendText(ctx: WhatsAppProviderContext, chatId: string, text: string): Promise<MessageResult> {
    return this.post(ctx, { messaging_product: 'whatsapp', to: chatId, type: 'text', text: { body: text } });
  }

  sendTemplate(ctx: WhatsAppProviderContext, chatId: string, templateName: string, parameters: string[] = []): Promise<MessageResult> {
    return this.post(ctx, {
      messaging_product: 'whatsapp', to: chatId, type: 'template',
      template: { name: templateName, language: { code: 'fr' }, components: parameters.length ? [{ type: 'body', parameters: parameters.map(text => ({ type: 'text', text })) }] : undefined },
    });
  }

  private unsupported(operation: string): never { throw new NotImplementedException(`MetaCloudProvider.${operation} is not implemented yet`); }
  sendImage(_ctx: WhatsAppProviderContext, _chatId: string, _media: MediaInput): Promise<MessageResult> { return Promise.reject(this.unsupported('sendImage')); }
  sendDocument(_ctx: WhatsAppProviderContext, _chatId: string, _media: MediaInput): Promise<MessageResult> { return Promise.reject(this.unsupported('sendDocument')); }
  sendAudio(_ctx: WhatsAppProviderContext, _chatId: string, _media: MediaInput): Promise<MessageResult> { return Promise.reject(this.unsupported('sendAudio')); }
  sendVideo(_ctx: WhatsAppProviderContext, _chatId: string, _media: MediaInput): Promise<MessageResult> { return Promise.reject(this.unsupported('sendVideo')); }
  sendLocation(_ctx: WhatsAppProviderContext, _chatId: string, _location: LocationInput): Promise<MessageResult> { return Promise.reject(this.unsupported('sendLocation')); }
  sendContact(_ctx: WhatsAppProviderContext, _chatId: string, _contact: ContactCard): Promise<MessageResult> { return Promise.reject(this.unsupported('sendContact')); }
  reactToMessage(_ctx: WhatsAppProviderContext, _chatId: string, _messageId: string, _emoji: string): Promise<void> { return Promise.reject(this.unsupported('reactToMessage')); }
  markAsRead(_ctx: WhatsAppProviderContext, _chatId: string): Promise<boolean> { return Promise.reject(this.unsupported('markAsRead')); }
  getConversation(_ctx: WhatsAppProviderContext, _chatId: string, _limit?: number): Promise<IncomingMessage[]> { return Promise.reject(this.unsupported('getConversation')); }
  getContacts(_ctx: WhatsAppProviderContext): Promise<Contact[]> { return Promise.reject(this.unsupported('getContacts')); }
  getContact(_ctx: WhatsAppProviderContext, _contactId: string): Promise<Contact | null> { return Promise.reject(this.unsupported('getContact')); }
}
