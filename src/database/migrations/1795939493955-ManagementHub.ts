import { MigrationInterface, QueryRunner } from "typeorm";

export class ManagementHub1795939493955 implements MigrationInterface {
    name = 'ManagementHub1795939493955'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "mgmt_tasks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "title" character varying(200) NOT NULL, "detail" text, "ownerId" uuid, "ownerName" character varying(80), "party" character varying(160), "urgency" character varying(10) NOT NULL DEFAULT 'SOON', "dueDate" date, "workstream" character varying(40), "source" text, "status" character varying(6) NOT NULL DEFAULT 'OPEN', "doneAt" TIMESTAMP WITH TIME ZONE, "doneById" uuid, "hubId" character varying(40), "createdById" uuid, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_766f6d7d47fd54bc27b467e07bb" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_0f1d07136558ab3484d9752192" ON "mgmt_tasks" ("ownerId") `);
        await queryRunner.query(`CREATE INDEX "IDX_6efec50088b9dda885f006d387" ON "mgmt_tasks" ("urgency") `);
        await queryRunner.query(`CREATE INDEX "IDX_cb88a619f858f283984e9cc9d5" ON "mgmt_tasks" ("dueDate") `);
        await queryRunner.query(`CREATE INDEX "IDX_82b522784e05abbfeca98e7a2e" ON "mgmt_tasks" ("workstream") `);
        await queryRunner.query(`CREATE INDEX "IDX_764c30c7d11649d5c87b5d4d3b" ON "mgmt_tasks" ("status") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_e1f504b001ba0242686f584c5c" ON "mgmt_tasks" ("hubId") `);
        await queryRunner.query(`CREATE TABLE "mgmt_decisions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "kind" character varying(10) NOT NULL, "question" text NOT NULL, "context" text, "withWho" character varying(120), "workstream" character varying(40), "status" character varying(8) NOT NULL DEFAULT 'OPEN', "answer" text, "answeredAt" TIMESTAMP WITH TIME ZONE, "answeredById" uuid, "playbookEntryId" uuid, "hubId" character varying(40), "createdById" uuid, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_87894b5544a8ba6cc474575d20c" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_121ce8476cc025f252388da4d4" ON "mgmt_decisions" ("kind") `);
        await queryRunner.query(`CREATE INDEX "IDX_a0d184edee8dba3a82e58216d1" ON "mgmt_decisions" ("workstream") `);
        await queryRunner.query(`CREATE INDEX "IDX_a9bbb202d01aec335eefc80fd5" ON "mgmt_decisions" ("status") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d27e1cec2159919ed3c085b598" ON "mgmt_decisions" ("hubId") `);
        await queryRunner.query(`CREATE TABLE "mgmt_suppliers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(160) NOT NULL, "group" character varying(10) NOT NULL DEFAULT 'SUPPLIER', "supplies" character varying(200), "contacts" jsonb NOT NULL DEFAULT '[]', "notes" text, "isActive" boolean NOT NULL DEFAULT true, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_07668dbb1b875fdabdf6e89069a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_fed3c95c3e56a34ae3fd4365be" ON "mgmt_suppliers" ("name") `);
        await queryRunner.query(`CREATE TABLE "mgmt_payables" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "supplierId" uuid NOT NULL, "what" text NOT NULL, "amount" numeric(12,2), "reference" character varying(160), "dueDate" date, "status" character varying(20) NOT NULL DEFAULT 'OUTSTANDING', "approvedById" uuid, "approvedAt" TIMESTAMP WITH TIME ZONE, "paidOn" date, "notes" text, "source" text, "documentName" character varying(200), "documentSize" integer, "documentContent" bytea, "hubId" character varying(40), "createdById" uuid, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_46128d28ad583debaf37d008cb7" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_dec3dc66ac3aea90cc133f9d39" ON "mgmt_payables" ("supplierId") `);
        await queryRunner.query(`CREATE INDEX "IDX_ae66202a74d9ef80f3d1e416f9" ON "mgmt_payables" ("dueDate") `);
        await queryRunner.query(`CREATE INDEX "IDX_9f3cfd432a6f91633da5dba8d7" ON "mgmt_payables" ("status") `);
        await queryRunner.query(`CREATE INDEX "IDX_8f33c879cac3649f6c0e09be8f" ON "mgmt_payables" ("paidOn") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_c6297c5c5d915f41a13c11d7e7" ON "mgmt_payables" ("hubId") `);
        await queryRunner.query(`CREATE TABLE "mgmt_season_plans" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "season" character varying(40) NOT NULL, "data" jsonb NOT NULL, "appliedSeasonId" uuid, "updatedById" uuid, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_4084d1c94c50efa4f996cfffedc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_e0049a55c0497da225e976f0ad" ON "mgmt_season_plans" ("season") `);
        await queryRunner.query(`CREATE TABLE "mgmt_season_plan_versions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "planId" uuid NOT NULL, "version" integer NOT NULL, "data" jsonb NOT NULL, "finalisedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "finalisedById" uuid, "appliedAt" TIMESTAMP WITH TIME ZONE, "appliedById" uuid, "applyReport" jsonb, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_mgmt_plan_version" UNIQUE ("planId", "version"), CONSTRAINT "PK_29582a7c2473bebfa56d92cea2d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_8ef45d72a934b85dc1240afe8a" ON "mgmt_season_plan_versions" ("planId") `);
        await queryRunner.query(`CREATE TABLE "mgmt_playbook_entries" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "section" character varying(12) NOT NULL, "topic" character varying(80) NOT NULL, "question" text NOT NULL, "say" text, "know" text, "audience" text array NOT NULL DEFAULT '{}', "source" text, "sourceDate" date, "sortOrder" integer NOT NULL DEFAULT '0', "isActive" boolean NOT NULL DEFAULT true, "decisionId" uuid, "hubKey" character varying(60), "updatedById" uuid, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_5469b528334e5d3fc8d26ac3492" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_14bd522f6f61fd71a4ab430847" ON "mgmt_playbook_entries" ("section") `);
        await queryRunner.query(`CREATE INDEX "IDX_f005ab9974355347aedfadaac9" ON "mgmt_playbook_entries" ("topic") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_3330e7e91798f4fe3c0614959b" ON "mgmt_playbook_entries" ("hubKey") `);
        await queryRunner.query(`ALTER TABLE "academy_events" ADD "concerns" character varying(120)`);
        await queryRunner.query(`ALTER TABLE "academy_events" ADD "repeatRule" character varying(8)`);
        await queryRunner.query(`ALTER TABLE "academy_events" ADD "important" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TYPE "public"."academy_events_kind_enum" RENAME TO "academy_events_kind_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."academy_events_kind_enum" AS ENUM('PITCH_BOOKING', 'MATCH', 'TOURNAMENT', 'EVENT', 'HOLIDAY', 'CAMP', 'MANAGEMENT', 'SCHOOL')`);
        await queryRunner.query(`ALTER TABLE "academy_events" ALTER COLUMN "kind" TYPE "public"."academy_events_kind_enum" USING "kind"::"text"::"public"."academy_events_kind_enum"`);
        await queryRunner.query(`DROP TYPE "public"."academy_events_kind_enum_old"`);
        await queryRunner.query(`ALTER TABLE "mgmt_tasks" ADD CONSTRAINT "FK_0f1d07136558ab3484d97521925" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "mgmt_payables" ADD CONSTRAINT "FK_dec3dc66ac3aea90cc133f9d395" FOREIGN KEY ("supplierId") REFERENCES "mgmt_suppliers"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "mgmt_payables" ADD CONSTRAINT "FK_a02e95c973342735df0e8f88e22" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "mgmt_season_plan_versions" ADD CONSTRAINT "FK_8ef45d72a934b85dc1240afe8ad" FOREIGN KEY ("planId") REFERENCES "mgmt_season_plans"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mgmt_season_plan_versions" DROP CONSTRAINT "FK_8ef45d72a934b85dc1240afe8ad"`);
        await queryRunner.query(`ALTER TABLE "mgmt_payables" DROP CONSTRAINT "FK_a02e95c973342735df0e8f88e22"`);
        await queryRunner.query(`ALTER TABLE "mgmt_payables" DROP CONSTRAINT "FK_dec3dc66ac3aea90cc133f9d395"`);
        await queryRunner.query(`ALTER TABLE "mgmt_tasks" DROP CONSTRAINT "FK_0f1d07136558ab3484d97521925"`);
        await queryRunner.query(`CREATE TYPE "public"."academy_events_kind_enum_old" AS ENUM('PITCH_BOOKING', 'MATCH', 'TOURNAMENT', 'EVENT', 'HOLIDAY', 'CAMP')`);
        await queryRunner.query(`ALTER TABLE "academy_events" ALTER COLUMN "kind" TYPE "public"."academy_events_kind_enum_old" USING "kind"::"text"::"public"."academy_events_kind_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."academy_events_kind_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."academy_events_kind_enum_old" RENAME TO "academy_events_kind_enum"`);
        await queryRunner.query(`ALTER TABLE "academy_events" DROP COLUMN "important"`);
        await queryRunner.query(`ALTER TABLE "academy_events" DROP COLUMN "repeatRule"`);
        await queryRunner.query(`ALTER TABLE "academy_events" DROP COLUMN "concerns"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_3330e7e91798f4fe3c0614959b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f005ab9974355347aedfadaac9"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_14bd522f6f61fd71a4ab430847"`);
        await queryRunner.query(`DROP TABLE "mgmt_playbook_entries"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8ef45d72a934b85dc1240afe8a"`);
        await queryRunner.query(`DROP TABLE "mgmt_season_plan_versions"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e0049a55c0497da225e976f0ad"`);
        await queryRunner.query(`DROP TABLE "mgmt_season_plans"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c6297c5c5d915f41a13c11d7e7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8f33c879cac3649f6c0e09be8f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_9f3cfd432a6f91633da5dba8d7"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ae66202a74d9ef80f3d1e416f9"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_dec3dc66ac3aea90cc133f9d39"`);
        await queryRunner.query(`DROP TABLE "mgmt_payables"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fed3c95c3e56a34ae3fd4365be"`);
        await queryRunner.query(`DROP TABLE "mgmt_suppliers"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d27e1cec2159919ed3c085b598"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a9bbb202d01aec335eefc80fd5"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a0d184edee8dba3a82e58216d1"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_121ce8476cc025f252388da4d4"`);
        await queryRunner.query(`DROP TABLE "mgmt_decisions"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e1f504b001ba0242686f584c5c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_764c30c7d11649d5c87b5d4d3b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_82b522784e05abbfeca98e7a2e"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_cb88a619f858f283984e9cc9d5"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6efec50088b9dda885f006d387"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0f1d07136558ab3484d9752192"`);
        await queryRunner.query(`DROP TABLE "mgmt_tasks"`);
    }

}
