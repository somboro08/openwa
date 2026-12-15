import { Module } from '@nestjs/common';
import { CrmModule } from '../crm/crm.module';
import { InboxModule } from '../inbox/inbox.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Session } from './entities/session.entity';
import { Message } from '../message/entities/message.entity';
import { SessionService } from './session.service';
import { SessionEngineLifecycle } from './session-engine-lifecycle.service';
import { SessionLidResolver } from './session-lid-resolver.service';
import { SessionLivenessWatchdog } from './session-liveness-watchdog.service';
import { MessageProjector } from './message-projector.service';
import { SessionErrorStore } from './session-error-store.service';
import { SessionController } from './session.controller';
import { WebhookModule } from '../webhook/webhook.module';
import { StatusStoreModule } from '../status-store/status-store.module';
import { SessionAuthBackupService } from './session-auth-backup.service';

@Module({
  // WebhookModule/StatusStoreModule do not import SessionModule back, so the dependency is
  // one-directional — no forwardRef() needed.
  imports: [CrmModule, InboxModule, TypeOrmModule.forFeature([Session, Message], 'data'), WebhookModule, StatusStoreModule],
  controllers: [SessionController],
  providers: [
    SessionService,
    SessionEngineLifecycle,
    SessionErrorStore,
    SessionLidResolver,
    SessionAuthBackupService,
    SessionLivenessWatchdog,
    MessageProjector,
  ],
  exports: [SessionService, MessageProjector],
})
export class SessionModule {}
