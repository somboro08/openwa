import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant, Role, Subscription, TenantQuota } from './entities';
import { randomUUID } from 'node:crypto';
import { DEFAULT_TENANT_ID } from './tenant.constants';

/** Read-only tenant lookup used by the upcoming authentication/tenant guard. */
@Injectable()
export class TenantContextService implements OnModuleInit {
  constructor(
    @InjectRepository(Tenant, 'data') private readonly tenants: Repository<Tenant>,
    @InjectRepository(Role, 'data') private readonly roles: Repository<Role>,
    @InjectRepository(Subscription, 'data') private readonly subscriptions: Repository<Subscription>,
    @InjectRepository(TenantQuota, 'data') private readonly quotas: Repository<TenantQuota>,
  ) {}

  async onModuleInit(): Promise<void> {
    let tenant = await this.tenants.findOne({ where: { slug: 'default' } });
    if (!tenant) {
      tenant = await this.tenants.save(
        this.tenants.create({ id: DEFAULT_TENANT_ID, slug: 'default', name: 'Default workspace' }),
      );
    }

    for (const role of [
      ['Owner', 'owner'],
      ['Admin', 'admin'],
      ['Manager', 'manager'],
      ['Agent', 'agent'],
      ['Viewer', 'viewer'],
    ]) {
      const exists = await this.roles.findOne({ where: { tenantId: tenant.id, code: role[1] } });
      if (!exists) {
        await this.roles.save(
          this.roles.create({
            id: randomUUID(),
            tenantId: tenant.id,
            name: role[0],
            code: role[1],
            isSystem: true,
          }),
        );
      }
    }

    const subscription = await this.subscriptions.findOne({ where: { tenantId: tenant.id } });
    if (!subscription) {
      await this.subscriptions.save(
        this.subscriptions.create({ id: randomUUID(), tenantId: tenant.id, planCode: 'prototype', status: 'trialing' }),
      );
    }
    const quota = await this.quotas.findOne({ where: { tenantId: tenant.id } });
    if (!quota) {
      await this.quotas.save(this.quotas.create({ id: randomUUID(), tenantId: tenant.id }));
    }
  }

  async requireById(id: string): Promise<Tenant> {
    const tenant = await this.tenants.findOne({ where: { id, status: 'active' } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return tenant;
  }

  async findDefault(): Promise<Tenant | null> {
    const id = process.env.DEFAULT_TENANT_ID;
    if (id) return this.tenants.findOne({ where: { id, status: 'active' } });
    return this.tenants.findOne({ where: { slug: 'default', status: 'active' } });
  }
}
