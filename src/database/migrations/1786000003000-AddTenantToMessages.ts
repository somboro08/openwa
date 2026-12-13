import { MigrationInterface, QueryRunner } from 'typeorm';
import { DEFAULT_TENANT_ID } from '../../modules/tenant/tenant.constants';

export class AddTenantToMessages1786000003000 implements MigrationInterface {
  name = 'AddTenantToMessages1786000003000';
  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('messages', 'tenantId'))) await queryRunner.query(`ALTER TABLE "messages" ADD COLUMN "tenantId" varchar(36)`);
    await queryRunner.query(`UPDATE "messages" SET "tenantId" = COALESCE((SELECT "tenantId" FROM "sessions" s WHERE s."id" = "messages"."sessionId"), '${DEFAULT_TENANT_ID}') WHERE "tenantId" IS NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_messages_tenantId" ON "messages" ("tenantId")`);
  }
  public async down(queryRunner: QueryRunner): Promise<void> { await queryRunner.query(`DROP INDEX IF EXISTS "IDX_messages_tenantId"`); }
}
