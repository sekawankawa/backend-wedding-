import { MigrationInterface, QueryRunner } from "typeorm";

export class SyncDatabase1797646174568 implements MigrationInterface {
    name = 'SyncDatabase1797646174568'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "packages" ADD "tags" jsonb`);
        await queryRunner.query(`ALTER TABLE "deals" ADD "service_item_id" uuid`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "dream_theme"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "dream_theme" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "ai_input_hash"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "ai_input_hash" character varying(64)`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "ai_generated_at"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "ai_generated_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "vendors" ALTER COLUMN "is_wo" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "deals" ADD CONSTRAINT "FK_7ce3039e575f510d0fb07e857d9" FOREIGN KEY ("service_item_id") REFERENCES "service_items"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "deals" DROP CONSTRAINT "FK_7ce3039e575f510d0fb07e857d9"`);
        await queryRunner.query(`ALTER TABLE "vendors" ALTER COLUMN "is_wo" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "ai_generated_at"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "ai_generated_at" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "ai_input_hash"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "ai_input_hash" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" DROP COLUMN "dream_theme"`);
        await queryRunner.query(`ALTER TABLE "wedding_plans" ADD "dream_theme" character varying(255)`);
        await queryRunner.query(`ALTER TABLE "deals" DROP COLUMN "service_item_id"`);
        await queryRunner.query(`ALTER TABLE "packages" DROP COLUMN "tags"`);
    }

}
