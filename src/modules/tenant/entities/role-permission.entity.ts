import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('role_permissions')
@Index('UQ_role_permissions_role_permission', ['roleId', 'permissionId'], { unique: true })
export class RolePermission {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) roleId: string;
  @Column({ type: 'varchar', length: 36 }) permissionId: string;
  @CreateDateColumn() createdAt: Date;
}
