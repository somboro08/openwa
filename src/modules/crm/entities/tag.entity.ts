import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('tags')
@Index('UQ_tags_tenant_name', ['tenantId', 'name'], { unique: true })
export class Tag {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'varchar', length: 80 }) name: string;
  @Column({ type: 'varchar', length: 20, nullable: true }) color: string | null;
  @CreateDateColumn() createdAt: Date;
}
