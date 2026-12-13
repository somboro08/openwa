import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getTenantContext } from '../../common/services/request-context';
import { Customer } from './entities';
import { CreateCustomerDto, UpdateCustomerDto } from './dto';

@Injectable()
export class CrmService {
  constructor(@InjectRepository(Customer, 'data') private readonly customers: Repository<Customer>) {}

  private tenantId(): string {
    const tenantId = getTenantContext()?.tenantId;
    if (!tenantId) throw new ForbiddenException('Tenant context is required');
    return tenantId;
  }

  async findAll(options: { search?: string; leadStatus?: string; limit?: number; offset?: number } = {}) {
    const tenantId = this.tenantId();
    const rawLimit = options.limit ?? 50;
    const rawOffset = options.offset ?? 0;
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100) : 50;
    const offset = Number.isFinite(rawOffset) ? Math.max(Math.trunc(rawOffset), 0) : 0;
    const query = this.customers
      .createQueryBuilder('customer')
      .where('customer.tenantId = :tenantId', { tenantId })
      .orderBy('customer.updatedAt', 'DESC')
      .skip(offset)
      .take(limit);
    if (options.leadStatus) query.andWhere('customer.leadStatus = :leadStatus', { leadStatus: options.leadStatus });
    if (options.search) {
      query.andWhere('(customer.name LIKE :search OR customer.phone LIKE :search OR customer.email LIKE :search)', {
        search: `%${options.search}%`,
      });
    }
    const [customers, total] = await query.getManyAndCount();
    return { customers, total, limit, offset };
  }

  async findOne(id: string): Promise<Customer> {
    const customer = await this.customers.findOne({ where: { id, tenantId: this.tenantId() } });
    if (!customer) throw new NotFoundException(`Customer with id '${id}' not found`);
    return customer;
  }

  async create(dto: CreateCustomerDto): Promise<Customer> {
    const tenantId = this.tenantId();
    const customer = this.customers.create({
      tenantId,
      phone: dto.phone,
      name: dto.name ?? null,
      email: dto.email ?? null,
      company: dto.company ?? null,
      source: dto.source ?? 'dashboard',
      leadStatus: dto.leadStatus ?? 'new',
      leadScore: dto.leadScore ?? 0,
    });
    return this.customers.save(customer);
  }

  async update(id: string, dto: UpdateCustomerDto): Promise<Customer> {
    const customer = await this.findOne(id);
    Object.assign(customer, dto);
    return this.customers.save(customer);
  }

  /** Used by the inbound message pipeline; the tenant is supplied by trusted session context. */
  async upsertFromWhatsApp(tenantId: string, phone: string, profile: { name?: string; avatarUrl?: string } = {}) {
    let customer = await this.customers.findOne({ where: { tenantId, phone } });
    if (!customer) {
      customer = this.customers.create({ tenantId, phone, name: profile.name ?? null, avatarUrl: profile.avatarUrl ?? null, source: 'whatsapp' });
    } else if (profile.name && !customer.name) {
      customer.name = profile.name;
    }
    customer.lastInteractionAt = new Date();
    return this.customers.save(customer);
  }
}
