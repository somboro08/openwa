import { MigrationInterface, QueryRunner } from 'typeorm';
import { DEFAULT_TENANT_ID } from '../../modules/tenant/tenant.constants';

/** Compatibility migration: keeps the legacy main SQLite auth database usable during tenant rollout. */
export class AddTenantToApiKeys1786000001000 implements MigrationInterface {
  name = 'AddTenantToApiKeys1786000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('api_keys', 'tenantId'))) {
      await queryRunner.query(`ALTER TABLE "api_keys" ADD COLUMN "tenantId" varchar(36)`);
    }
    await queryRunner.query(`UPDATE "api_keys" SET "tenantId" = '${DEFAULT_TENANT_ID}' WHERE "tenantId" IS NULL`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_api_keys_tenantId" ON "api_keys" ("tenantId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_api_keys_tenantId"`);
    // SQLite cannot safely drop a column without rebuilding a user-owned table; leave the nullable
    // compatibility column in place so reverting never destroys credentials.
  }
}
