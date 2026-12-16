import { MigrationInterface, QueryRunner } from "typeorm";

export class WoAndDream1797393477891 implements MigrationInterface {
    name = 'WoAndDream1797393477891'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "packages" ADD "tags" jsonb`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "dream_theme" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "dream_notes" text`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "ai_result" jsonb`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "ai_input_hash" character varying(64)`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "ai_generated_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "vendors" ADD "is_wo" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "vendors" DROP COLUMN "is_wo"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "ai_generated_at"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "ai_input_hash"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "ai_result"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "dream_notes"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "dream_theme"`);
        await queryRunner.query(`ALTER TABLE "packages" DROP COLUMN "tags"`);
    }

}
