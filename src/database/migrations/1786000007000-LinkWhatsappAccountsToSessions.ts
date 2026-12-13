import { MigrationInterface, QueryRunner } from 'typeorm';

export class LinkWhatsappAccountsToSessions1786000007000 implements MigrationInterface {
  name = 'LinkWhatsappAccountsToSessions1786000007000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('whatsapp_accounts', 'sessionId'))) {
      await queryRunner.query(`ALTER TABLE "whatsapp_accounts" ADD COLUMN "sessionId" varchar(36)`);
    }
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_whatsapp_accounts_tenant_session" ON "whatsapp_accounts" ("tenantId", "sessionId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_whatsapp_accounts_tenant_session"`);
    await queryRunner.query(`ALTER TABLE "whatsapp_accounts" DROP COLUMN "sessionId"`);
  }
}
