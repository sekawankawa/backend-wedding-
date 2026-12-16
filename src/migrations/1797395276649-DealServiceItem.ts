import { MigrationInterface, QueryRunner } from "typeorm";

export class DealServiceItem1797395276649 implements MigrationInterface {
    name = 'DealServiceItem1797395276649'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "deals" ADD "service_item_id" uuid`);
        await queryRunner.query(`ALTER TABLE "deals" ADD CONSTRAINT "FK_7ce3039e575f510d0fb07e857d9" FOREIGN KEY ("service_item_id") REFERENCES "service_items"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "deals" DROP CONSTRAINT "FK_7ce3039e575f510d0fb07e857d9"`);
        await queryRunner.query(`ALTER TABLE "deals" DROP COLUMN "service_item_id"`);
    }

}
