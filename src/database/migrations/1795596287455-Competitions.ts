import { MigrationInterface, QueryRunner } from "typeorm";

/** Competition squads (25 Nov 2026): competitions, their squads and the players picked (any age group). New tables only. */

export class Competitions1795596287455 implements MigrationInterface {
    name = 'Competitions1795596287455'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "competitions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "name" character varying(120) NOT NULL, "kind" character varying(20) NOT NULL, "seasonId" uuid, "startDate" date, "endDate" date, "location" character varying(160), "notes" text, "feeAmount" numeric(10,2), "status" character varying(12) NOT NULL DEFAULT 'PLANNED', "cancelReason" character varying(250), "createdById" uuid, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_ef273910798c3a542b475e75c7d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_a54f78553fc4f7bdf39d083871" ON "competitions" ("kind") `);
        await queryRunner.query(`CREATE INDEX "IDX_27560e5b24b1833740672ffc87" ON "competitions" ("seasonId") `);
        await queryRunner.query(`CREATE INDEX "IDX_91fa147b7e907c88e7654c0579" ON "competitions" ("status") `);
        await queryRunner.query(`CREATE TABLE "competition_squads" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "competitionId" uuid NOT NULL, "name" character varying(80) NOT NULL, "category" character varying(40), "coachId" uuid, "maxPlayers" integer, "notes" text, "sortOrder" integer NOT NULL DEFAULT '0', "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_9492b29567bb2566d1aec819357" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_95d43153c074fda0f4c38a5374" ON "competition_squads" ("competitionId") `);
        await queryRunner.query(`CREATE TABLE "competition_entries" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "competitionId" uuid NOT NULL, "squadId" uuid NOT NULL, "playerId" uuid NOT NULL, "status" character varying(12) NOT NULL DEFAULT 'INVITED', "note" character varying(40), "invoiceId" uuid, "addedById" uuid, "statusAt" TIMESTAMP WITH TIME ZONE, "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_competition_entry_player" UNIQUE ("competitionId", "playerId"), CONSTRAINT "PK_50a987ada17e74d836b8d0e7512" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_2463872b7b3b3f9ef73b0f20f2" ON "competition_entries" ("competitionId") `);
        await queryRunner.query(`CREATE INDEX "IDX_add3500e57153d79c4878fa78a" ON "competition_entries" ("squadId") `);
        await queryRunner.query(`CREATE INDEX "IDX_4702fd137a9b441ee37fab346f" ON "competition_entries" ("playerId") `);
        await queryRunner.query(`ALTER TABLE "competitions" ADD CONSTRAINT "FK_27560e5b24b1833740672ffc871" FOREIGN KEY ("seasonId") REFERENCES "seasons"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "competition_squads" ADD CONSTRAINT "FK_95d43153c074fda0f4c38a53742" FOREIGN KEY ("competitionId") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "competition_squads" ADD CONSTRAINT "FK_ba2d027057ee5e8639c13971dc4" FOREIGN KEY ("coachId") REFERENCES "coaches"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "competition_entries" ADD CONSTRAINT "FK_add3500e57153d79c4878fa78a5" FOREIGN KEY ("squadId") REFERENCES "competition_squads"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "competition_entries" ADD CONSTRAINT "FK_4702fd137a9b441ee37fab346f2" FOREIGN KEY ("playerId") REFERENCES "players"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "competition_entries" ADD CONSTRAINT "FK_4281066f09869a9a624fe36a8e9" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "competition_entries" DROP CONSTRAINT "FK_4281066f09869a9a624fe36a8e9"`);
        await queryRunner.query(`ALTER TABLE "competition_entries" DROP CONSTRAINT "FK_4702fd137a9b441ee37fab346f2"`);
        await queryRunner.query(`ALTER TABLE "competition_entries" DROP CONSTRAINT "FK_add3500e57153d79c4878fa78a5"`);
        await queryRunner.query(`ALTER TABLE "competition_squads" DROP CONSTRAINT "FK_ba2d027057ee5e8639c13971dc4"`);
        await queryRunner.query(`ALTER TABLE "competition_squads" DROP CONSTRAINT "FK_95d43153c074fda0f4c38a53742"`);
        await queryRunner.query(`ALTER TABLE "competitions" DROP CONSTRAINT "FK_27560e5b24b1833740672ffc871"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4702fd137a9b441ee37fab346f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_add3500e57153d79c4878fa78a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_2463872b7b3b3f9ef73b0f20f2"`);
        await queryRunner.query(`DROP TABLE "competition_entries"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_95d43153c074fda0f4c38a5374"`);
        await queryRunner.query(`DROP TABLE "competition_squads"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_91fa147b7e907c88e7654c0579"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_27560e5b24b1833740672ffc87"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a54f78553fc4f7bdf39d083871"`);
        await queryRunner.query(`DROP TABLE "competitions"`);
    }

}
