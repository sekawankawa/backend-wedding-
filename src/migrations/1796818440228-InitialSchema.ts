
import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1796818440228
  implements MigrationInterface {
  name = "InitialSchema1796818440228";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Schema sudah dibuat oleh migration sebelumnya.
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Tidak ada perubahan schema yang perlu dibatalkan.
  }
}
