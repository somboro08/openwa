import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('conversation_assignments')
@Index('IDX_conversation_assignments_tenant_conversation', ['tenantId', 'conversationId', 'createdAt'])
export class ConversationAssignment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'varchar', length: 36 }) conversationId: string;
  @Column({ type: 'varchar', length: 36, nullable: true }) assignedUserId: string | null;
  @Column({ type: 'varchar', length: 36, nullable: true }) assignedByUserId: string | null;
  @Column({ type: 'varchar', length: 100, nullable: true }) reason: string | null;
  @CreateDateColumn() createdAt: Date;
}
