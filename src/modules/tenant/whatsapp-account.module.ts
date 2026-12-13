import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WhatsAppProviderModule } from '../../providers/whatsapp/whatsapp-provider.module';
import { Session } from '../session/entities/session.entity';
import { WhatsappAccount } from './entities/whatsapp-account.entity';
import { WhatsappAccountController } from './whatsapp-account.controller';
import { WhatsappAccountService } from './whatsapp-account.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([WhatsappAccount, Session], 'data'),
    WhatsAppProviderModule,
  ],
  controllers: [WhatsappAccountController],
  providers: [WhatsappAccountService],
  exports: [WhatsappAccountService],
})
export class WhatsappAccountModule {}
