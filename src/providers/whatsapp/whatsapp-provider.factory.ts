import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { WHATSAPP_CREDENTIAL_RESOLVER } from './credential-resolver.interface';
import type { WhatsAppCredentialResolver } from './credential-resolver.interface';
import { MetaCloudProvider } from './meta-cloud.provider';
import { OpenWAProvider } from './openwa.provider';
import { WhatsappAccount } from '../../modules/tenant/entities/whatsapp-account.entity';
import type { WhatsAppProvider, WhatsAppProviderContext } from './whatsapp-provider.interface';

export type WhatsAppProviderName = 'openwa' | 'meta_cloud';

/** Selects an adapter at the application boundary; business services stay provider-agnostic. */
@Injectable()
export class WhatsAppProviderFactory {
  constructor(
    private readonly openwa: OpenWAProvider,
    private readonly metaCloud: MetaCloudProvider,
    @Inject(WHATSAPP_CREDENTIAL_RESOLVER)
    private readonly credentials: WhatsAppCredentialResolver,
  ) {}

  get(provider: string): WhatsAppProvider {
    switch (provider.toLowerCase()) {
      case 'openwa':
      case 'whatsapp_web':
        return this.openwa;
      case 'meta_cloud':
      case 'meta':
      case 'cloud_api':
        return this.metaCloud;
      default:
        throw new BadRequestException(`Unsupported WhatsApp provider: ${provider}`);
    }
  }

  /**
   * Builds only non-secret routing context. The access token is resolved by the caller's
   * credential service at execution time and is never read from the account entity here.
   */
  context(sessionId: string, providerAccountId?: string, accessToken?: string, apiVersion?: string): WhatsAppProviderContext {
    return { sessionId, providerAccountId, accessToken, apiVersion };
  }

  async contextForAccount(
    sessionId: string,
    provider: string,
    providerAccountId: string,
    credentialsReference?: string,
    apiVersion?: string,
  ): Promise<{ provider: WhatsAppProvider; context: WhatsAppProviderContext }> {
    const selected = this.get(provider);
    const accessToken = provider.toLowerCase() === 'openwa'
      ? undefined
      : await this.credentials.resolve(credentialsReference ?? '');
    return { provider: selected, context: this.context(sessionId, providerAccountId, accessToken, apiVersion) };
  }

  async contextForPersistedAccount(
    sessionId: string,
    account: WhatsappAccount,
    apiVersion?: string,
  ): Promise<{ provider: WhatsAppProvider; context: WhatsAppProviderContext }> {
    return this.contextForAccount(
      sessionId,
      account.provider,
      account.providerPhoneId ?? account.providerAccountId,
      account.credentialsReference,
      apiVersion,
    );
  }
}
