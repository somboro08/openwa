import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Tenant,
  User,
  Role,
  Permission,
  RolePermission,
  Membership,
  Subscription,
  TenantQuota,
  WhatsappAccount,
} from './entities';
import { TenantContextService } from './tenant-context.service';

/** SaaS identity and tenant-owned account foundation. Routes are added in the user-auth slice. */
@Module({
  imports: [
    TypeOrmModule.forFeature(
      [Tenant, User, Role, Permission, RolePermission, Membership, Subscription, TenantQuota, WhatsappAccount],
      'data',
    ),
  ],
  providers: [TenantContextService],
  exports: [TypeOrmModule, TenantContextService],
})
export class TenantModule {}
