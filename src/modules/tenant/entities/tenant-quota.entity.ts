import { Column, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('tenant_quotas')
@Index('UQ_tenant_quotas_tenant', ['tenantId'], { unique: true })
export class TenantQuota {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'int', nullable: true }) maxUsers: number | null;
  @Column({ type: 'int', nullable: true }) maxContacts: number | null;
  @Column({ type: 'int', nullable: true }) maxMessagesPerDay: number | null;
  @Column({ type: 'bigint', nullable: true }) maxAiTokensPerMonth: number | null;
  @Column({ type: 'int', nullable: true }) maxAgents: number | null;
  @Column({ type: 'bigint', nullable: true }) maxStorageBytes: number | null;
  @Column({ type: 'int', nullable: true }) maxWhatsappAccounts: number | null;
  @UpdateDateColumn() updatedAt: Date;
}
