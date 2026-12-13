import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('customer_tags')
@Index('UQ_customer_tags_customer_tag', ['customerId', 'tagId'], { unique: true })
export class CustomerTag {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 36 }) tenantId: string;
  @Column({ type: 'varchar', length: 36 }) customerId: string;
  @Column({ type: 'varchar', length: 36 }) tagId: string;
  @CreateDateColumn() createdAt: Date;
}
