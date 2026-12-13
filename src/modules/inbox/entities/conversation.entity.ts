import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

@Entity('conversations')
@Index('UQ_conversations_tenant_session_provider', ['tenantId', 'sessionId', 'providerConversationId'], { unique: true })
@Index('IDX_conversations_tenant_status', ['tenantId', 'status'])
@Index('IDX_conversations_tenant_assignee', ['tenantId', 'assignedUserId'])
export class Conversation {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'varchar', length: 36 }) sessionId: string;
  @Column({ type: 'varchar', length: 36 }) customerId: string;
  @Column({ type: 'varchar', length: 255 }) providerConversationId: string;
  @Column({ type: 'varchar', length: 36, nullable: true }) assignedUserId: string | null;
  @Column({ type: 'varchar', length: 30, default: 'open' }) status: string;
  @Column({ type: 'varchar', length: 20, default: 'normal' }) priority: string;
  @Column({ type: 'varchar', length: 80, nullable: true }) source: string | null;
  @Column({ type: 'varchar', length: 30, default: 'unknown' }) consentStatus: string;
  @Column({ type: 'int', default: 0 }) unreadCount: number;
  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer }) lastMessageAt: Date | null;
  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer }) lastCustomerMessageAt: Date | null;
  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer }) lastAgentMessageAt: Date | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
