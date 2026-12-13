import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

@Entity('memberships')
@Index('UQ_memberships_tenant_user', ['tenantId', 'userId'], { unique: true })
@Index('IDX_memberships_tenant_status', ['tenantId', 'status'])
export class Membership {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'varchar', length: 36 }) userId: string;
  @Column({ type: 'varchar', length: 36 }) roleId: string;
  @Column({ type: 'varchar', length: 30, default: 'active' }) status: string;
  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer }) joinedAt: Date | null;
  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer }) invitedAt: Date | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
