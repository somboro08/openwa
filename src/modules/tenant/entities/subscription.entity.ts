import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { jsonColumnType } from '../../../common/utils/column-types';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

@Entity('subscriptions')
@Index('UQ_subscriptions_tenant', ['tenantId'], { unique: true })
export class Subscription {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'varchar', length: 50 }) planCode: string;
  @Column({ type: 'varchar', length: 40, nullable: true }) provider: string | null;
  @Column({ type: 'varchar', length: 255, nullable: true }) providerSubscriptionId: string | null;
  @Column({ type: 'varchar', length: 30, default: 'trialing' }) status: string;
  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer }) currentPeriodStart: Date | null;
  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer }) currentPeriodEnd: Date | null;
  @Column({ type: 'boolean', default: false }) cancelAtPeriodEnd: boolean;
  @Column({ type: jsonColumnType(), nullable: true }) metadata: Record<string, unknown> | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
