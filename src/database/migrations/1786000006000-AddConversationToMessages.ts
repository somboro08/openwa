import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddConversationToMessages1786000006000 implements MigrationInterface {
  name = 'AddConversationToMessages1786000006000';
  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasColumn('messages', 'conversationId'))) await queryRunner.query(`ALTER TABLE "messages" ADD COLUMN "conversationId" varchar(36)`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_messages_conversationId" ON "messages" ("conversationId")`);
  }
  public async down(queryRunner: QueryRunner): Promise<void> { await queryRunner.query(`DROP INDEX IF EXISTS "IDX_messages_conversationId"`); }
}
