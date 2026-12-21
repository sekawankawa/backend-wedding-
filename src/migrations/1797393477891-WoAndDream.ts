
import { MigrationInterface, QueryRunner } from 'typeorm';

export class WoAndDream1797393477891 implements MigrationInterface {
  name = 'WoAndDream1797393477891';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // PACKAGES: tambahkan tags jika belum tersedia.
    await queryRunner.query(`
      ALTER TABLE "packages"
      ADD COLUMN IF NOT EXISTS "tags" jsonb
    `);

    // WEDDING PLANS: tambahkan kolom yang belum tersedia.
    await queryRunner.query(`
      ALTER TABLE "wedding_plans"
      ADD COLUMN IF NOT EXISTS "dream_theme" varchar(100)
    `);

    await queryRunner.query(`
      ALTER TABLE "wedding_plans"
      ADD COLUMN IF NOT EXISTS "dream_notes" text
    `);

    await queryRunner.query(`
      ALTER TABLE "wedding_plans"
      ADD COLUMN IF NOT EXISTS "ai_result" jsonb
    `);

    await queryRunner.query(`
      ALTER TABLE "wedding_plans"
      ADD COLUMN IF NOT EXISTS "ai_input_hash" varchar(64)
    `);

    await queryRunner.query(`
      ALTER TABLE "wedding_plans"
      ADD COLUMN IF NOT EXISTS "ai_generated_at" timestamptz
    `);

    // Samakan tipe kolom dengan WeddingPlan entity.
    await queryRunner.query(`
      ALTER TABLE "wedding_plans"
      ALTER COLUMN "dream_theme" TYPE varchar(100)
    `);

    await queryRunner.query(`
      ALTER TABLE "wedding_plans"
      ALTER COLUMN "ai_input_hash" TYPE varchar(64)
    `);

    // Asumsi timestamp lama disimpan dalam UTC.
    await queryRunner.query(`
      ALTER TABLE "wedding_plans"
      ALTER COLUMN "ai_generated_at" TYPE timestamptz
      USING "ai_generated_at" AT TIME ZONE 'UTC'
    `);

    // VENDORS: samakan dengan Vendor entity.
    await queryRunner.query(`
      UPDATE "vendors"
      SET "is_wo" = false
      WHERE "is_wo" IS NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "vendors"
      ALTER COLUMN "is_wo" SET DEFAULT false
    `);

    await queryRunner.query(`
      ALTER TABLE "vendors"
      ALTER COLUMN "is_wo" SET NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Tidak menghapus kolom karena sebagian sudah ada
    // sebelum migration dijalankan.
  }
}
