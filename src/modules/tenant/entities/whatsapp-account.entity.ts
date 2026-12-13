import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { jsonColumnType } from '../../../common/utils/column-types';
import { dateColumnType } from '../../../common/utils/column-types';
import { DateTransformer } from '../../../common/transformers/date.transformer';

@Entity('whatsapp_accounts')
@Index('UQ_whatsapp_accounts_provider_account', ['tenantId', 'provider', 'providerAccountId'], { unique: true })
@Index('IDX_whatsapp_accounts_tenant_status', ['tenantId', 'status'])
@Index('IDX_whatsapp_accounts_tenant_session', ['tenantId', 'sessionId'])
export class WhatsappAccount {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'varchar', length: 30 }) provider: string;
  @Column({ type: 'varchar', length: 255 }) providerAccountId: string;
  @Column({ type: 'varchar', length: 255, nullable: true }) providerPhoneId: string | null;
  @Column({ type: 'varchar', length: 40, nullable: true }) phoneNumber: string | null;
  @Column({ type: 'varchar', length: 160, nullable: true }) displayName: string | null;
  @Column({ type: 'varchar', length: 30, default: 'pending' }) status: string;
  @Column({ type: 'varchar', length: 255 }) credentialsReference: string;
  @Column({ type: 'varchar', length: 36, nullable: true }) sessionId: string | null;
  @Column({ type: 'varchar', length: 255, nullable: true }) webhookReference: string | null;
  @Column({ type: jsonColumnType(), nullable: true }) metadata: Record<string, unknown> | null;
  @Column({ type: dateColumnType(), nullable: true, transformer: DateTransformer }) lastSeenAt: Date | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
