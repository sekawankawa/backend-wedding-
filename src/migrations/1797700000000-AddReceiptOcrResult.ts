import { MigrationInterface, QueryRunner } from "typeorm";

export class AddReceiptOcrResult1797700000000 implements MigrationInterface {
    name = 'AddReceiptOcrResult1797700000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "receipts" ADD "ocr_result" jsonb`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "receipts" DROP COLUMN "ocr_result"`);
    }
}
