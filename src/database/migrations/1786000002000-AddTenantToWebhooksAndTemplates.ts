import { MigrationInterface, QueryRunner } from 'typeorm';
import { DEFAULT_TENANT_ID } from '../../modules/tenant/tenant.constants';

/** Adds tenant provenance to existing session-owned operational resources. */
export class AddTenantToWebhooksAndTemplates1786000002000 implements MigrationInterface {
  name = 'AddTenantToWebhooksAndTemplates1786000002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['webhooks', 'templates']) {
      if (!(await queryRunner.hasColumn(table, 'tenantId'))) {
        await queryRunner.query(`ALTER TABLE "${table}" ADD COLUMN "tenantId" varchar(36)`);
      }
      await queryRunner.query(`UPDATE "${table}" SET "tenantId" = '${DEFAULT_TENANT_ID}' WHERE "tenantId" IS NULL`);
      await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_${table}_tenantId" ON "${table}" ("tenantId")`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_webhooks_tenantId"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_templates_tenantId"`);
  }
}
