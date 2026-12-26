import { MigrationInterface, QueryRunner } from "typeorm";

export class Baseline1798289868704 implements MigrationInterface {
    name = 'Baseline1798289868704'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

        // Database lama (sudah punya tabel): jangan buat ulang, cukup lengkapi kolom yang kurang.
        if (await queryRunner.hasTable('users')) {
            await this.upgradeExisting(queryRunner);
            return;
        }

        await queryRunner.query(`CREATE TABLE "device_tokens" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "user_id" uuid NOT NULL, "fcm_token" character varying(255) NOT NULL, "platform" character varying(20) NOT NULL, CONSTRAINT "UQ_52448abf66ece84fb989738c355" UNIQUE ("fcm_token"), CONSTRAINT "PK_84700be257607cfb1f9dc2e52c3" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "plan_members" ("plan_id" uuid NOT NULL, "user_id" uuid NOT NULL, "member_role" character varying(20) NOT NULL DEFAULT 'partner', "joined_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_48bf4b3c484b380cd1193d68ef7" PRIMARY KEY ("plan_id", "user_id"))`);
        await queryRunner.query(`CREATE TABLE "messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "conversation_id" uuid NOT NULL, "sender_id" uuid NOT NULL, "type" character varying(20) NOT NULL DEFAULT 'text', "content" text, "attachment_url" character varying(255), "is_read" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_18325f38ae6de43878487eff986" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_messages_conversation_created" ON "messages"  ("conversation_id", "created_at") `);
        await queryRunner.query(`CREATE TABLE "package_items" ("package_id" uuid NOT NULL, "service_item_id" uuid NOT NULL, CONSTRAINT "PK_caa20b0a9222c3693c78ff3da01" PRIMARY KEY ("package_id", "service_item_id"))`);
        await queryRunner.query(`CREATE TABLE "packages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "vendor_id" uuid NOT NULL, "name" character varying(150) NOT NULL, "description" text, "price" numeric(14,2) NOT NULL, "min_guests" integer, "max_guests" integer, "concept" character varying(100), "is_active" boolean NOT NULL DEFAULT true, "image_url" character varying(255), "price_unit" character varying(30) NOT NULL DEFAULT 'paket', "tags" jsonb, CONSTRAINT "PK_020801f620e21f943ead9311c98" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "schedules" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "plan_id" uuid NOT NULL, "deal_id" uuid, "title" character varying(150) NOT NULL, "description" text, "type" character varying(30) NOT NULL DEFAULT 'custom', "source" character varying(20) NOT NULL DEFAULT 'manual', "start_at" TIMESTAMP NOT NULL, "end_at" TIMESTAMP, "remind_at" TIMESTAMP, "is_done" boolean NOT NULL DEFAULT false, "created_by" uuid, CONSTRAINT "PK_7e33fc2ea755a5765e3564e66dd" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_schedules_remind_at" ON "schedules"  ("remind_at") `);
        await queryRunner.query(`CREATE INDEX "idx_schedules_plan_start" ON "schedules"  ("plan_id", "start_at") `);
        await queryRunner.query(`CREATE TABLE "deals" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "plan_need_id" uuid NOT NULL, "vendor_id" uuid NOT NULL, "conversation_id" uuid NOT NULL, "package_id" uuid, "service_item_id" uuid, "booking_code" character varying(20), "groom_name" character varying(150), "bride_name" character varying(150), "whatsapp" character varying(20), "contact_email" character varying(150), "guest_count" integer, "province" character varying(100), "city" character varying(100), "district" character varying(100), "address_line" character varying(255), "address_detail" character varying(255), "notes" text, "reject_reason" text, "amount" numeric(14,2) NOT NULL, "event_date" date NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'pending', "responded_at" TIMESTAMP, "confirm_deadline" TIMESTAMP, "confirmed_at" TIMESTAMP, CONSTRAINT "PK_8c66f03b250f613ff8615940b4b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_deals_vendor_status" ON "deals"  ("vendor_id", "status") `);
        await queryRunner.query(`CREATE INDEX "idx_deals_need_status" ON "deals"  ("plan_need_id", "status") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "uq_deals_booking_code" ON "deals"  ("booking_code") `);
        await queryRunner.query(`CREATE TABLE "conversations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "plan_id" uuid NOT NULL, "vendor_id" uuid NOT NULL, "last_message_at" TIMESTAMP, "origin_package_id" uuid, CONSTRAINT "uq_conversations_plan_vendor" UNIQUE ("plan_id", "vendor_id"), CONSTRAINT "PK_ee34f4f7ced4ec8681f26bf04ef" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "document_scans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "task_id" uuid NOT NULL, "image_path" character varying(255) NOT NULL, "page_number" integer NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_8c16d4c15457e349caf012609cd" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "document_tasks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "plan_id" uuid NOT NULL, "title" character varying(150) NOT NULL, "description" text, "due_date" date, "is_done" boolean NOT NULL DEFAULT false, "completed_at" TIMESTAMP, CONSTRAINT "PK_1455ed9d4786e7ed823eac237eb" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "savings_contributions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "goal_id" uuid NOT NULL, "user_id" uuid NOT NULL, "amount" numeric(14,2) NOT NULL, "contributed_at" TIMESTAMP WITH TIME ZONE NOT NULL, "description" character varying(255), CONSTRAINT "PK_2df255cb0de0da5d8e9c9d2a3a7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "savings_notes" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "goal_id" uuid NOT NULL, "author_id" uuid NOT NULL, "content" text NOT NULL, CONSTRAINT "PK_7014e6f10f87215fa29d0642648" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "savings_goals" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "plan_id" uuid NOT NULL, "title" character varying(150) NOT NULL, "target_amount" numeric(14,2) NOT NULL, "use_total_budget" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_4f1e133521cfbf2b4252bd8f09d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "wedding_plans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "title" character varying(150) NOT NULL, "wedding_date" date, "total_budget" numeric(14,2) NOT NULL DEFAULT '0', "guest_count" integer, "venue_type" character varying(50), "concept" character varying(100), "city" character varying(100), "dream_theme" character varying(100), "dream_notes" text, "ai_result" jsonb, "ai_input_hash" character varying(64), "ai_generated_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_999676ad6a51b8c8f903f78aeaa" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "receipts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "plan_need_id" uuid NOT NULL, "deal_id" uuid, "uploaded_by" uuid NOT NULL, "image_path" character varying(255) NOT NULL, "processed_image_path" character varying(255), "ocr_raw_text" text, "ocr_amount" numeric(14,2), "ocr_date" date, "ocr_recipient" character varying(150), "ocr_result" jsonb, "amount" numeric(14,2), "transaction_date" date, "recipient_name" character varying(150), "is_confirmed" boolean NOT NULL DEFAULT false, "validation_status" character varying(20) NOT NULL DEFAULT 'pending', "validation_note" text, "validated_at" TIMESTAMP, CONSTRAINT "PK_5e8182d7c29e023da6e1ff33bfe" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "plan_needs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "plan_id" uuid NOT NULL, "category_id" uuid NOT NULL, "status" character varying(30) NOT NULL DEFAULT 'belum_dipilih', "notes" text, CONSTRAINT "uq_plan_needs_plan_category" UNIQUE ("plan_id", "category_id"), CONSTRAINT "PK_01550f2f97ae084e1393b0ea991" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "service_categories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "name" character varying(100) NOT NULL, "icon" character varying(100), "sort_order" integer NOT NULL DEFAULT '0', CONSTRAINT "UQ_7ef2e28b495d09a4eb28997c653" UNIQUE ("name"), CONSTRAINT "PK_fe4da5476c4ffe5aa2d3524ae68" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "service_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "vendor_id" uuid NOT NULL, "category_id" uuid NOT NULL, "name" character varying(150) NOT NULL, "description" text, "price" numeric(14,2) NOT NULL, "unit" character varying(30), "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_7383c18e3c8e4956860b117728a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "vendors" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "user_id" uuid NOT NULL, "store_name" character varying(150) NOT NULL, "description" text, "phone" character varying(20) NOT NULL, "address" text NOT NULL, "city" character varying(100) NOT NULL, "logo_url" character varying(255), "rating_avg" numeric(3,2) NOT NULL DEFAULT '0', "review_count" integer NOT NULL DEFAULT '0', "verification_status" character varying(20) NOT NULL DEFAULT 'pending', "rejection_reason" text, "verified_at" TIMESTAMP, "verified_by" uuid, "bank_name" character varying(50), "bank_account_number" character varying(30), "bank_account_holder" character varying(100), "is_wo" boolean NOT NULL DEFAULT false, CONSTRAINT "UQ_65b4134d1ddc73872e6abee2c17" UNIQUE ("user_id"), CONSTRAINT "REL_65b4134d1ddc73872e6abee2c1" UNIQUE ("user_id"), CONSTRAINT "PK_9c956c9797edfae5c6ddacc4e6e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "name" character varying(150) NOT NULL, "email" character varying(150) NOT NULL, "password_hash" character varying(255) NOT NULL, "phone" character varying(20), "role" character varying(20) NOT NULL DEFAULT 'user', "refresh_token_hash" character varying(255), "is_active" boolean NOT NULL DEFAULT true, "nickname" character varying(50), "avatar_url" character varying(255), "birth_year" smallint, "gender" character varying(10), "city" character varying(100), "province" character varying(100), "terms_accepted_at" TIMESTAMP, "password_reset_hash" character varying(64), "password_reset_expires_at" TIMESTAMP, CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "vendor_blocked_dates" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "vendor_id" uuid NOT NULL, "date" date NOT NULL, "reason" character varying(150), "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "uq_vendor_blocked_date" UNIQUE ("vendor_id", "date"), CONSTRAINT "PK_0086596f514ea3bf82eb72e972a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "chatbot_messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "session_id" uuid NOT NULL, "role" character varying(20) NOT NULL, "content" text NOT NULL, "payload" jsonb, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_fa71cffb10870b351cfad908cfc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "chatbot_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "user_id" uuid NOT NULL, "plan_id" uuid, "title" character varying(150), CONSTRAINT "PK_cceaa5ac7326e15858987f9dde9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "tasks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "plan_id" uuid NOT NULL, "title" character varying(150) NOT NULL, "category" character varying(50) NOT NULL DEFAULT 'Umum', "due_date" date, "priority" character varying(20) NOT NULL DEFAULT 'important', "is_done" boolean NOT NULL DEFAULT false, "completed_at" TIMESTAMP, CONSTRAINT "PK_8d12ff38fcc62aaba2cab748772" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_tasks_plan_done_due" ON "tasks"  ("plan_id", "is_done", "due_date") `);
        await queryRunner.query(`CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "type" character varying(20) NOT NULL, "title" character varying(150) NOT NULL, "body" text, "data" jsonb, "is_read" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_notifications_user_read" ON "notifications"  ("user_id", "is_read", "created_at") `);
        await queryRunner.query(`CREATE TABLE "reviews" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "vendor_id" uuid NOT NULL, "user_id" uuid NOT NULL, "deal_id" uuid NOT NULL, "rating" smallint NOT NULL, "comment" text, CONSTRAINT "uq_reviews_deal" UNIQUE ("deal_id"), CONSTRAINT "PK_231ae565c273ee700b283f15c1d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_reviews_vendor_created" ON "reviews"  ("vendor_id", "created_at") `);
        await queryRunner.query(`CREATE TABLE "admin_audit_logs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "admin_id" uuid NOT NULL, "action" character varying(50) NOT NULL, "target_type" character varying(30) NOT NULL, "target_id" uuid, "meta" jsonb, "created_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_de7a8fc2fbb525484c71a86bb96" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "idx_admin_audit_target" ON "admin_audit_logs"  ("target_type", "target_id") `);
        await queryRunner.query(`CREATE INDEX "idx_admin_audit_created" ON "admin_audit_logs"  ("created_at") `);
        await queryRunner.query(`ALTER TABLE "device_tokens" ADD CONSTRAINT "FK_17e1f528b993c6d55def4cf5bea" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "plan_members" ADD CONSTRAINT "FK_0988507c7613213b91d32be82f5" FOREIGN KEY ("plan_id") REFERENCES "wedding_plans"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "plan_members" ADD CONSTRAINT "FK_112040db3ba25a13a073fbc1b2f" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "messages" ADD CONSTRAINT "FK_3bc55a7c3f9ed54b520bb5cfe23" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "messages" ADD CONSTRAINT "FK_22133395bd13b970ccd0c34ab22" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "package_items" ADD CONSTRAINT "FK_4af1566b499be54342efb0b96c1" FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "package_items" ADD CONSTRAINT "FK_7d7fab3a2d1dd778e9a46d3f36d" FOREIGN KEY ("service_item_id") REFERENCES "service_items"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "packages" ADD CONSTRAINT "FK_21b98d7e81619309475f0ccd832" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "schedules" ADD CONSTRAINT "FK_d09436cc35110ef81616e3899cc" FOREIGN KEY ("plan_id") REFERENCES "wedding_plans"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "schedules" ADD CONSTRAINT "FK_006ee2ab645d26fd9a082cedca0" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "schedules" ADD CONSTRAINT "FK_c586acbf0fb865568c014a7a0b0" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "deals" ADD CONSTRAINT "FK_c4c25bc0762f21028960e44f85d" FOREIGN KEY ("plan_need_id") REFERENCES "plan_needs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "deals" ADD CONSTRAINT "FK_cc76947e2eabc2041020c55ed2d" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "deals" ADD CONSTRAINT "FK_ef59761f0847d1572ff97e5f975" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "deals" ADD CONSTRAINT "FK_4cad2c8924954b360a188c3e6d6" FOREIGN KEY ("package_id") REFERENCES "packages"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "deals" ADD CONSTRAINT "FK_7ce3039e575f510d0fb07e857d9" FOREIGN KEY ("service_item_id") REFERENCES "service_items"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "conversations" ADD CONSTRAINT "FK_9b4bbe214d440be9d0b338045d3" FOREIGN KEY ("plan_id") REFERENCES "wedding_plans"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "conversations" ADD CONSTRAINT "FK_6bdac49ab0bb6cbe6e4c240cc51" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "conversations" ADD CONSTRAINT "FK_3cfa4e977122b69701d1ccc2b74" FOREIGN KEY ("origin_package_id") REFERENCES "packages"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "document_scans" ADD CONSTRAINT "FK_2d97f458c0a7f827a7bddb24328" FOREIGN KEY ("task_id") REFERENCES "document_tasks"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "document_tasks" ADD CONSTRAINT "FK_0c5d4ee82d6e2290db911e3c2f8" FOREIGN KEY ("plan_id") REFERENCES "wedding_plans"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "savings_contributions" ADD CONSTRAINT "FK_5d6691cecbfc1fa95992285a3e4" FOREIGN KEY ("goal_id") REFERENCES "savings_goals"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "savings_contributions" ADD CONSTRAINT "FK_b9f14a718fc42a98c44c1af0a46" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "savings_notes" ADD CONSTRAINT "FK_500fb644eeefd49000b4e7c98d4" FOREIGN KEY ("goal_id") REFERENCES "savings_goals"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "savings_notes" ADD CONSTRAINT "FK_1a6d17128d35d83ef89b47e8670" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "savings_goals" ADD CONSTRAINT "FK_7b19e9b2dee6336b83d7e40be71" FOREIGN KEY ("plan_id") REFERENCES "wedding_plans"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "receipts" ADD CONSTRAINT "FK_3b24b6573e63d4dbe4d1492fcf5" FOREIGN KEY ("plan_need_id") REFERENCES "plan_needs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "receipts" ADD CONSTRAINT "FK_4812d1aae7644a0b9a4bcf6a9eb" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "receipts" ADD CONSTRAINT "FK_9a596b9ead4988c759da0068fd9" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "plan_needs" ADD CONSTRAINT "FK_24dae5613a69c2f3a1832d6190b" FOREIGN KEY ("plan_id") REFERENCES "wedding_plans"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "plan_needs" ADD CONSTRAINT "FK_ecb27777656a2c13c9a0608c81b" FOREIGN KEY ("category_id") REFERENCES "service_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "service_items" ADD CONSTRAINT "FK_999790f0bd055f96671a3ada0d2" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "service_items" ADD CONSTRAINT "FK_5d387faa15470d0ded3692e83ea" FOREIGN KEY ("category_id") REFERENCES "service_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "vendors" ADD CONSTRAINT "FK_65b4134d1ddc73872e6abee2c17" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "vendors" ADD CONSTRAINT "FK_78afa1be66b2c519c7ffdacc99d" FOREIGN KEY ("verified_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "vendor_blocked_dates" ADD CONSTRAINT "FK_f23148467e56a363bf893b026cb" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "chatbot_messages" ADD CONSTRAINT "FK_c9f574b27886366ff2c39dcf797" FOREIGN KEY ("session_id") REFERENCES "chatbot_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "chatbot_sessions" ADD CONSTRAINT "FK_14009f567a35146a193ff343064" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "chatbot_sessions" ADD CONSTRAINT "FK_a623554f9d440210622c16e70e6" FOREIGN KEY ("plan_id") REFERENCES "wedding_plans"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "tasks" ADD CONSTRAINT "FK_31a280e3d0a129221e614c63125" FOREIGN KEY ("plan_id") REFERENCES "wedding_plans"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "notifications" ADD CONSTRAINT "FK_9a8a82462cab47c73d25f49261f" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "FK_9ac2c42bb939e88ca13e0c6b288" FOREIGN KEY ("vendor_id") REFERENCES "vendors"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "FK_728447781a30bc3fcfe5c2f1cdf" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "reviews" ADD CONSTRAINT "FK_4df25cb31458103d57cfc40bc30" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "FK_01a78e07962ed72eaf9ccae990b" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    private async upgradeExisting(q: QueryRunner): Promise<void> {
        await q.query(`ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "birth_year" smallint`);

        await q.query(`CREATE TABLE IF NOT EXISTS "admin_audit_logs" (
            "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
            "admin_id" uuid NOT NULL,
            "action" character varying(50) NOT NULL,
            "target_type" character varying(30) NOT NULL,
            "target_id" uuid,
            "meta" jsonb,
            "created_at" TIMESTAMP NOT NULL DEFAULT now(),
            CONSTRAINT "PK_de7a8fc2fbb525484c71a86bb96" PRIMARY KEY ("id"))`);
        await q.query(`CREATE INDEX IF NOT EXISTS "idx_admin_audit_target" ON "admin_audit_logs" ("target_type", "target_id")`);
        await q.query(`CREATE INDEX IF NOT EXISTS "idx_admin_audit_created" ON "admin_audit_logs" ("created_at")`);
        await q.query(`DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_01a78e07962ed72eaf9ccae990b') THEN
              ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "FK_01a78e07962ed72eaf9ccae990b"
                FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE CASCADE;
            END IF; END $$`);

        await q.query(`ALTER TABLE "packages" ADD COLUMN IF NOT EXISTS "tags" jsonb`);

        await q.query(`ALTER TABLE "wedding_plans" ADD COLUMN IF NOT EXISTS "dream_theme" character varying(100)`);
        await q.query(`ALTER TABLE "wedding_plans" ADD COLUMN IF NOT EXISTS "dream_notes" text`);
        await q.query(`ALTER TABLE "wedding_plans" ADD COLUMN IF NOT EXISTS "ai_result" jsonb`);
        await q.query(`ALTER TABLE "wedding_plans" ADD COLUMN IF NOT EXISTS "ai_input_hash" character varying(64)`);
        await q.query(`ALTER TABLE "wedding_plans" ADD COLUMN IF NOT EXISTS "ai_generated_at" TIMESTAMP WITH TIME ZONE`);

        await q.query(`ALTER TABLE "vendors" ADD COLUMN IF NOT EXISTS "is_wo" boolean NOT NULL DEFAULT false`);

        await q.query(`ALTER TABLE "deals" ADD COLUMN IF NOT EXISTS "service_item_id" uuid`);
        await q.query(`DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_7ce3039e575f510d0fb07e857d9') THEN
              ALTER TABLE "deals" ADD CONSTRAINT "FK_7ce3039e575f510d0fb07e857d9"
                FOREIGN KEY ("service_item_id") REFERENCES "service_items"("id") ON DELETE SET NULL;
            END IF; END $$`);

        await q.query(`ALTER TABLE "receipts" ADD COLUMN IF NOT EXISTS "ocr_result" jsonb`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        throw new Error(
            'Baseline tidak boleh di-revert (akan menghapus seluruh skema). ' +
            'Buat database baru jika ingin mengulang dari awal.',
        );
    }
}