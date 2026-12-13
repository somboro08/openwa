import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { jsonColumnType } from '../../../common/utils/column-types';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

@Entity('customers')
@Index('UQ_customers_tenant_phone', ['tenantId', 'phone'], { unique: true })
@Index('IDX_customers_tenant_lead_status', ['tenantId', 'leadStatus'])
@Index('IDX_customers_tenant_score', ['tenantId', 'leadScore'])
export class Customer {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'varchar', length: 40 }) phone: string;
  @Column({ type: 'varchar', length: 160, nullable: true }) name: string | null;
  @Column({ type: 'varchar', length: 320, nullable: true }) email: string | null;
  @Column({ type: 'varchar', length: 160, nullable: true }) company: string | null;
  @Column({ type: 'text', nullable: true }) avatarUrl: string | null;
  @Column({ type: 'varchar', length: 80, nullable: true }) source: string | null;
  @Column({ type: 'varchar', length: 30, default: 'active' }) status: string;
  @Column({ type: 'varchar', length: 30, default: 'new' }) leadStatus: string;
  @Column({ type: 'int', default: 0 }) leadScore: number;
  @Column({ type: 'text', nullable: true }) notes: string | null;
  @Column({ type: jsonColumnType(), nullable: true }) preferences: Record<string, unknown> | null;
  @Column({ type: 'varchar', length: 30, default: 'unknown' }) consentStatus: string;
  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer }) lastInteractionAt: Date | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
