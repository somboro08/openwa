import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Conversation, ConversationAssignment, InternalNote } from './entities';
import { InboxService } from './inbox.service';
import { InboxController } from './inbox.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Conversation, ConversationAssignment, InternalNote], 'data')],
  controllers: [InboxController],
  providers: [InboxService],
  exports: [TypeOrmModule, InboxService],
})
export class InboxModule {}
