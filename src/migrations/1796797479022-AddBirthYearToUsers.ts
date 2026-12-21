import { MigrationInterface, QueryRunner } from "typeorm";

export class AddBirthYearToUsers1796797479022 implements MigrationInterface {
    name = 'AddBirthYearToUsers1796797479022'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" RENAME COLUMN "birth_date" TO "birth_year"`);
        await queryRunner.query(`CREATE TABLE "admin_audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "admin_id" uuid NOT NULL, "action" character varying(50) NOT NULL, "target_type" character varying(30) NOT NULL, "target_id" uuid, "meta" jsonb, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_de7a8fc2fbb525484c71a86bb96" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_admin_audit_target" ON "admin_audit_logs"  ("target_type", "target_id") `);
        await queryRunner.query(`CREATE INDEX "idx_admin_audit_created" ON "admin_audit_logs"  ("created_at") `);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "birth_year"`);
        await queryRunner.query(`ALTER TABLE "users" ADD "birth_year" smallint`);
        await queryRunner.query(`ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "FK_01a78e07962ed72eaf9ccae990b" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "admin_audit_logs" DROP CONSTRAINT "FK_01a78e07962ed72eaf9ccae990b"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "birth_year"`);
        await queryRunner.query(`ALTER TABLE "users" ADD "birth_year" date`);
        await queryRunner.query(`DROP INDEX "public"."idx_admin_audit_created"`);
        await queryRunner.query(`DROP INDEX "public"."idx_admin_audit_target"`);
        await queryRunner.query(`DROP TABLE "admin_audit_logs"`);
        await queryRunner.query(`ALTER TABLE "users" RENAME COLUMN "birth_year" TO "birth_date"`);
    }

}
