import { MigrationInterface, QueryRunner } from 'typeorm';
import { DEFAULT_TENANT_ID } from '../../modules/tenant/tenant.constants';

/** Backfills all pre-SaaS OpenWA sessions into the default tenant. */
export class AddTenantToSessions1786000001000 implements MigrationInterface {
  name = 'AddTenantToSessions1786000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('sessions', 'tenantId'))) {
      await queryRunner.query(`ALTER TABLE "sessions" ADD COLUMN "tenantId" varchar(36)`);
    }
    await queryRunner.query(`UPDATE "sessions" SET "tenantId" = '${DEFAULT_TENANT_ID}' WHERE "tenantId" IS NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_sessions_tenantId" ON "sessions" ("tenantId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_sessions_tenantId"`);
  }
}
