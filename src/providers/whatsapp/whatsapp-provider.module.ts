import { Module } from '@nestjs/common';
import { OpenWAProvider } from './openwa.provider';
import { WHATSAPP_PROVIDER } from './whatsapp-provider.interface';
import { MetaCloudProvider } from './meta-cloud.provider';
import { WhatsAppProviderFactory } from './whatsapp-provider.factory';
import { EnvWhatsAppCredentialResolver } from './env-credential-resolver.service';
import { WHATSAPP_CREDENTIAL_RESOLVER } from './credential-resolver.interface';
import { TenantModule } from '../../modules/tenant/tenant.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WhatsappAccount } from '../../modules/tenant/entities/whatsapp-account.entity';
import { WhatsAppDispatchService } from './whatsapp-dispatch.service';

@Module({
  imports: [TenantModule, TypeOrmModule.forFeature([WhatsappAccount], 'data')],
  providers: [
    OpenWAProvider,
    MetaCloudProvider,
    WhatsAppProviderFactory,
    EnvWhatsAppCredentialResolver,
    WhatsAppDispatchService,
    { provide: WHATSAPP_CREDENTIAL_RESOLVER, useExisting: EnvWhatsAppCredentialResolver },
    { provide: WHATSAPP_PROVIDER, useExisting: OpenWAProvider },
  ],
  exports: [
    OpenWAProvider,
    MetaCloudProvider,
    WhatsAppProviderFactory,
    WHATSAPP_PROVIDER,
    WHATSAPP_CREDENTIAL_RESOLVER,
    WhatsAppDispatchService,
  ],
})
export class WhatsAppProviderModule {}
