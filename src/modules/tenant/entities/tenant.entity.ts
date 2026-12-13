import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { jsonColumnType } from '../../../common/utils/column-types';

@Entity('tenants')
@Index('UQ_tenants_slug', ['slug'], { unique: true })
export class Tenant {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 80 }) slug: string;
  @Column({ type: 'varchar', length: 160 }) name: string;
  @Column({ type: 'varchar', length: 30, default: 'active' }) status: string;
  @Column({ type: 'varchar', length: 80, default: 'UTC' }) timezone: string;
  @Column({ type: 'varchar', length: 12, default: 'fr' }) defaultLocale: string;
  @Column({ type: 'varchar', length: 3, default: 'XOF' }) currency: string;
  @Column({ type: jsonColumnType(), nullable: true }) branding: Record<string, unknown> | null;
  @Column({ type: jsonColumnType(), nullable: true }) settings: Record<string, unknown> | null;
  @CreateDateColumn() createdAt: Date;
  @UpdateDateColumn() updatedAt: Date;
}
