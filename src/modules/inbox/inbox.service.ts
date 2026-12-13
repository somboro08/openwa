import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { getTenantContext } from '../../common/services/request-context';
import { Conversation, ConversationAssignment, InternalNote } from './entities';
import { AssignConversationDto, CreateInternalNoteDto, UpdateConversationDto } from './dto';
import { randomUUID } from 'node:crypto';

@Injectable()
export class InboxService {
  constructor(
    @InjectRepository(Conversation, 'data') private readonly conversations: Repository<Conversation>,
    @InjectRepository(ConversationAssignment, 'data') private readonly assignments: Repository<ConversationAssignment>,
    @InjectRepository(InternalNote, 'data') private readonly notes: Repository<InternalNote>,
  ) {}

  private tenantId(): string {
    const id = getTenantContext()?.tenantId;
    if (!id) throw new ForbiddenException('Tenant context is required');
    return id;
  }

  findAll(status?: string) {
    const tenantId = this.tenantId();
    return this.conversations.find({
      where: { tenantId, ...(status ? { status } : {}) },
      order: { lastMessageAt: 'DESC', updatedAt: 'DESC' },
      take: 100,
    });
  }

  async findOne(id: string): Promise<Conversation> {
    const conversation = await this.conversations.findOne({ where: { id, tenantId: this.tenantId() } });
    if (!conversation) throw new NotFoundException(`Conversation with id '${id}' not found`);
    return conversation;
  }

  async update(id: string, dto: UpdateConversationDto): Promise<Conversation> {
    const conversation = await this.findOne(id);
    Object.assign(conversation, dto);
    return this.conversations.save(conversation);
  }

  async assign(id: string, dto: AssignConversationDto): Promise<Conversation> {
    const tenantId = this.tenantId();
    const conversation = await this.findOne(id);
    conversation.assignedUserId = dto.assignedUserId ?? null;
    await this.assignments.save(this.assignments.create({ tenantId, conversationId: id, assignedUserId: conversation.assignedUserId, reason: dto.reason ?? null }));
    return this.conversations.save(conversation);
  }

  async addNote(id: string, dto: CreateInternalNoteDto): Promise<InternalNote> {
    const tenantId = this.tenantId();
    await this.findOne(id);
    const userId = getTenantContext()?.userId;
    if (!userId) throw new ForbiddenException('User context is required for internal notes');
    return this.notes.save(this.notes.create({ tenantId, conversationId: id, authorUserId: userId, body: dto.body }));
  }

  listNotes(id: string): Promise<InternalNote[]> {
    return this.findOne(id).then(() => this.notes.find({ where: { tenantId: this.tenantId(), conversationId: id }, order: { createdAt: 'ASC' } }));
  }

  /** Idempotent conversation projection used by the trusted WhatsApp inbound pipeline. */
  async upsertFromWhatsApp(tenantId: string, sessionId: string, providerConversationId: string, customerId: string) {
    let conversation = await this.conversations.findOne({ where: { tenantId, sessionId, providerConversationId } });
    if (!conversation) {
      conversation = this.conversations.create({
        id: randomUUID(), tenantId, sessionId, customerId, providerConversationId,
        status: 'open', priority: 'normal', consentStatus: 'unknown', unreadCount: 0,
      });
    }
    conversation.customerId = customerId;
    conversation.lastMessageAt = new Date();
    conversation.lastCustomerMessageAt = new Date();
    conversation.unreadCount += 1;
    return this.conversations.save(conversation);
  }
}
