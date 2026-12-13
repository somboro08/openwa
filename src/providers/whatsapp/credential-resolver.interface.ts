export const WHATSAPP_CREDENTIAL_RESOLVER = Symbol('WHATSAPP_CREDENTIAL_RESOLVER');

/** Secret lookup port. Implementations must never log or persist the returned value. */
export interface WhatsAppCredentialResolver {
  resolve(reference: string): Promise<string>;
}
