import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Customer, Tag, CustomerTag, CustomerEvent } from './entities';
import { CrmService } from './crm.service';
import { CrmController } from './crm.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Customer, Tag, CustomerTag, CustomerEvent], 'data')],
  controllers: [CrmController],
  providers: [CrmService],
  exports: [TypeOrmModule, CrmService],
})
export class CrmModule {}
