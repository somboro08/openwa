import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('internal_notes')
@Index('IDX_internal_notes_tenant_conversation', ['tenantId', 'conversationId', 'createdAt'])
export class InternalNote {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'varchar', length: 36 }) conversationId: string;
  @Column({ type: 'varchar', length: 36 }) authorUserId: string;
  @Column({ type: 'text' }) body: string;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
