import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCrmFoundation1786000004000 implements MigrationInterface {
  name = 'CreateCrmFoundation1786000004000';
  public async up(queryRunner: QueryRunner): Promise<void> {
    const pg = queryRunner.dataSource.options.type === 'postgres';
    const json = pg ? 'jsonb' : 'text';
    const date = pg ? 'timestamptz' : 'datetime';
    const now = pg ? 'CURRENT_TIMESTAMP' : "(datetime('now'))";
    const id = 'varchar(36) PRIMARY KEY NOT NULL';
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "customers" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "phone" varchar(40) NOT NULL, "name" varchar(160), "email" varchar(320), "company" varchar(160), "avatarUrl" text, "source" varchar(80), "status" varchar(30) NOT NULL DEFAULT 'active', "leadStatus" varchar(30) NOT NULL DEFAULT 'new', "leadScore" integer NOT NULL DEFAULT 0, "notes" text, "preferences" ${json}, "consentStatus" varchar(30) NOT NULL DEFAULT 'unknown', "lastInteractionAt" ${date}, "createdAt" ${date} NOT NULL DEFAULT ${now}, "updatedAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "UQ_customers_tenant_phone" UNIQUE ("tenantId", "phone"), CONSTRAINT "CK_customers_lead_score" CHECK ("leadScore" BETWEEN 0 AND 100))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "tags" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "name" varchar(80) NOT NULL, "color" varchar(20), "createdAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "UQ_tags_tenant_name" UNIQUE ("tenantId", "name"))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "customer_tags" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "customerId" varchar(36) NOT NULL, "tagId" varchar(36) NOT NULL, "createdAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "FK_customer_tags_customer" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE, CONSTRAINT "FK_customer_tags_tag" FOREIGN KEY ("tagId") REFERENCES "tags"("id") ON DELETE CASCADE, CONSTRAINT "UQ_customer_tags_customer_tag" UNIQUE ("customerId", "tagId"))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "customer_events" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "customerId" varchar(36) NOT NULL, "eventType" varchar(80) NOT NULL, "source" varchar(50), "payload" ${json}, "createdAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "FK_customer_events_customer" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_customers_tenant_lead_status" ON "customers" ("tenantId", "leadStatus")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_customers_tenant_score" ON "customers" ("tenantId", "leadScore")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_customer_tags_tenant_customer" ON "customer_tags" ("tenantId", "customerId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_customer_events_tenant_customer_created" ON "customer_events" ("tenantId", "customerId", "createdAt")`);
  }
  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['customer_events', 'customer_tags', 'tags', 'customers']) await queryRunner.query(`DROP TABLE IF EXISTS "${table}"`);
  }
}
