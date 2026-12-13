import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { jsonColumnType, dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

@Entity('customer_events')
@Index('IDX_customer_events_tenant_customer_created', ['tenantId', 'customerId', 'createdAt'])
export class CustomerEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'varchar', length: 36 }) customerId: string;
  @Column({ type: 'varchar', length: 80 }) eventType: string;
  @Column({ type: 'varchar', length: 50, nullable: true }) source: string | null;
  @Column({ type: jsonColumnType(), nullable: true }) payload: Record<string, unknown> | null;
  @CreateDateColumn({ type: dateColumnType(), transformer: DateTransformer }) createdAt: Date;
}
