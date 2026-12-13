import { MigrationInterface, QueryRunner } from 'typeorm';

/** First SaaS slice: tenant identity, memberships, quotas and provider accounts. */
export class CreateSaasFoundation1786000000000 implements MigrationInterface {
  name = 'CreateSaasFoundation1786000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const pg = queryRunner.dataSource.options.type === 'postgres';
    const json = pg ? 'jsonb' : 'text';
    const bool = pg ? 'boolean' : 'integer';
    const date = pg ? 'timestamptz' : 'datetime';
    const now = pg ? 'CURRENT_TIMESTAMP' : "(datetime('now'))";
    const id = 'varchar(36) PRIMARY KEY NOT NULL';
    const fk = (table: string) => `REFERENCES "${table}"("id") ON DELETE CASCADE`;

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "tenants" ("id" ${id}, "slug" varchar(80) NOT NULL, "name" varchar(160) NOT NULL, "status" varchar(30) NOT NULL DEFAULT 'active', "timezone" varchar(80) NOT NULL DEFAULT 'UTC', "defaultLocale" varchar(12) NOT NULL DEFAULT 'fr', "currency" varchar(3) NOT NULL DEFAULT 'XOF', "branding" ${json}, "settings" ${json}, "createdAt" ${date} NOT NULL DEFAULT ${now}, "updatedAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "UQ_tenants_slug" UNIQUE ("slug"))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "users" ("id" ${id}, "email" varchar(320) NOT NULL, "passwordHash" varchar(255) NOT NULL, "displayName" varchar(160) NOT NULL, "avatarUrl" text, "status" varchar(30) NOT NULL DEFAULT 'active', "lastLoginAt" ${date}, "totpSecretEnc" text, "totpEnabled" ${bool} NOT NULL DEFAULT ${pg ? 'false' : '0'}, "createdAt" ${date} NOT NULL DEFAULT ${now}, "updatedAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "UQ_users_email" UNIQUE ("email"))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "roles" ("id" ${id}, "tenantId" varchar(36), "name" varchar(80) NOT NULL, "code" varchar(40) NOT NULL, "description" text, "isSystem" ${bool} NOT NULL DEFAULT ${pg ? 'false' : '0'}, "createdAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "FK_roles_tenant" FOREIGN KEY ("tenantId") ${fk('tenants')}, CONSTRAINT "UQ_roles_tenant_code" UNIQUE ("tenantId", "code"))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "permissions" ("id" ${id}, "code" varchar(100) NOT NULL, "description" text, "createdAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "UQ_permissions_code" UNIQUE ("code"))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "role_permissions" ("id" ${id}, "roleId" varchar(36) NOT NULL, "permissionId" varchar(36) NOT NULL, "createdAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "FK_role_permissions_role" FOREIGN KEY ("roleId") ${fk('roles')}, CONSTRAINT "FK_role_permissions_permission" FOREIGN KEY ("permissionId") ${fk('permissions')}, CONSTRAINT "UQ_role_permissions_role_permission" UNIQUE ("roleId", "permissionId"))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "memberships" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "userId" varchar(36) NOT NULL, "roleId" varchar(36) NOT NULL, "status" varchar(30) NOT NULL DEFAULT 'active', "joinedAt" ${date}, "invitedAt" ${date}, "createdAt" ${date} NOT NULL DEFAULT ${now}, "updatedAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "FK_memberships_tenant" FOREIGN KEY ("tenantId") ${fk('tenants')}, CONSTRAINT "FK_memberships_user" FOREIGN KEY ("userId") ${fk('users')}, CONSTRAINT "FK_memberships_role" FOREIGN KEY ("roleId") ${fk('roles')}, CONSTRAINT "UQ_memberships_tenant_user" UNIQUE ("tenantId", "userId"))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "subscriptions" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "planCode" varchar(50) NOT NULL, "provider" varchar(40), "providerSubscriptionId" varchar(255), "status" varchar(30) NOT NULL DEFAULT 'trialing', "currentPeriodStart" ${date}, "currentPeriodEnd" ${date}, "cancelAtPeriodEnd" ${bool} NOT NULL DEFAULT ${pg ? 'false' : '0'}, "metadata" ${json}, "createdAt" ${date} NOT NULL DEFAULT ${now}, "updatedAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "FK_subscriptions_tenant" FOREIGN KEY ("tenantId") ${fk('tenants')}, CONSTRAINT "UQ_subscriptions_tenant" UNIQUE ("tenantId"))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "tenant_quotas" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "maxUsers" integer, "maxContacts" integer, "maxMessagesPerDay" integer, "maxAiTokensPerMonth" bigint, "maxAgents" integer, "maxStorageBytes" bigint, "maxWhatsappAccounts" integer, "updatedAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "FK_tenant_quotas_tenant" FOREIGN KEY ("tenantId") ${fk('tenants')}, CONSTRAINT "UQ_tenant_quotas_tenant" UNIQUE ("tenantId"))`);
    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "whatsapp_accounts" ("id" ${id}, "tenantId" varchar(36) NOT NULL, "provider" varchar(30) NOT NULL, "providerAccountId" varchar(255) NOT NULL, "providerPhoneId" varchar(255), "phoneNumber" varchar(40), "displayName" varchar(160), "status" varchar(30) NOT NULL DEFAULT 'pending', "credentialsReference" varchar(255) NOT NULL, "webhookReference" varchar(255), "metadata" ${json}, "lastSeenAt" ${date}, "createdAt" ${date} NOT NULL DEFAULT ${now}, "updatedAt" ${date} NOT NULL DEFAULT ${now}, CONSTRAINT "FK_whatsapp_accounts_tenant" FOREIGN KEY ("tenantId") ${fk('tenants')}, CONSTRAINT "UQ_whatsapp_accounts_provider_account" UNIQUE ("tenantId", "provider", "providerAccountId"))`);

    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_memberships_tenant_status" ON "memberships" ("tenantId", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_whatsapp_accounts_tenant_status" ON "whatsapp_accounts" ("tenantId", "status")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_roles_tenant" ON "roles" ("tenantId")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_subscriptions_tenant_status" ON "subscriptions" ("tenantId", "status")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ['whatsapp_accounts', 'tenant_quotas', 'subscriptions', 'memberships', 'role_permissions', 'permissions', 'roles', 'users', 'tenants']) {
      await queryRunner.query(`DROP TABLE IF EXISTS "${table}"`);
    }
  }
}
