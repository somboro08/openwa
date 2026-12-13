import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('roles')
@Index('UQ_roles_tenant_code', ['tenantId', 'code'], { unique: true })
export class Role {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36, nullable: true }) tenantId: string | null;
  @Column({ type: 'varchar', length: 80 }) name: string;
  @Column({ type: 'varchar', length: 40 }) code: string;
  @Column({ type: 'text', nullable: true }) description: string | null;
  @Column({ type: 'boolean', default: false }) isSystem: boolean;
  @CreateDateColumn() createdAt: Date;
}
