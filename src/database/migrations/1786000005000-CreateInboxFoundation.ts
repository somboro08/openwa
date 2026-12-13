import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateInboxFoundation1786000005000 implements MigrationInterface {
  name = 'CreateInboxFoundation1786000005000';
  public async up(queryRunner: QueryRunner): Promise<void> {
    const pg = queryRunner.dataSource.options.type === 'postgres';
    const date = pg ? 'timestamptz' : 'datetime';
    const now = pg ? 'CURRENT_TIMESTAMP' : "(datetime('now'))";
    const id = 'varchar(36) PRIMARY KEY NOT NULL';
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "conversations" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "sessionId" varchar(36) NOT NULL, "customerId" varchar(36) NOT NULL, "providerConversationId" varchar(255) NOT NULL, "assignedUserId" varchar(36), "status" varchar(30) NOT NULL DEFAULT 'open', "priority" varchar(20) NOT NULL DEFAULT 'normal', "source" varchar(80), "consentStatus" varchar(30) NOT NULL DEFAULT 'unknown', "unreadCount" integer NOT NULL DEFAULT 0, "lastMessageAt" ${date}, "lastCustomerMessageAt" ${date}, "lastAgentMessageAt" ${date}, "createdAt" ${date} NOT NULL DEFAULT ${now}, "updatedAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "UQ_conversations_tenant_session_provider" UNIQUE ("tenantId", "sessionId", "providerConversationId"), CONSTRAINT "FK_conversations_customer" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE)`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "conversation_assignments" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "conversationId" varchar(36) NOT NULL, "assignedUserId" varchar(36), "assignedByUserId" varchar(36), "reason" varchar(100), "createdAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "FK_assignments_conversation" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE)`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "internal_notes" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "conversationId" varchar(36) NOT NULL, "authorUserId" varchar(36) NOT NULL, "body" text NOT NULL, "createdAt" ${date} NOT NULL DEFAULT ${now}, "updatedAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "FK_notes_conversation" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_conversations_tenant_status" ON "conversations" ("tenantId", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_conversations_tenant_assignee" ON "conversations" ("tenantId", "assignedUserId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_assignments_tenant_conversation" ON "conversation_assignments" ("tenantId", "conversationId", "createdAt")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_notes_tenant_conversation" ON "internal_notes" ("tenantId", "conversationId", "createdAt")`);
  }
  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['internal_notes', 'conversation_assignments', 'conversations']) await queryRunner.query(`DROP TABLE IF EXISTS "${table}"`);
  }
}
