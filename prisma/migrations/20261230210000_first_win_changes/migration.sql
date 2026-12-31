-- CreateEnum
CREATE TYPE "FirstWinChangeStatus" AS ENUM ('queued', 'working', 'done', 'failed');

-- AlterTable
ALTER TABLE "first_win_builds" ADD COLUMN "alive_at" TIMESTAMP(3),
ADD COLUMN "link_warm" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "alerted_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "first_win_changes" (
    "id" TEXT NOT NULL,
    "build_id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "status" "FirstWinChangeStatus" NOT NULL DEFAULT 'queued',
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "stage" TEXT,
    "result" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),

    CONSTRAINT "first_win_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "first_win_changes_build_id_created_at_idx" ON "first_win_changes"("build_id", "created_at");

-- CreateIndex
CREATE INDEX "first_win_changes_status_idx" ON "first_win_changes"("status");

-- AddForeignKey
ALTER TABLE "first_win_changes" ADD CONSTRAINT "first_win_changes_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "first_win_builds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- What each request taught us: how the call went, what it cost, and what was built.
CREATE TYPE "FirstWinOutcome" AS ENUM ('no_show', 'showed', 'won', 'lost');

ALTER TABLE "first_win_builds" ADD COLUMN "outcome" "FirstWinOutcome",
ADD COLUMN "outcome_at" TIMESTAMP(3),
ADD COLUMN "call_notes" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN "cost_usd" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "build_minutes" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "parts_used" JSONB NOT NULL DEFAULT '[]';

CREATE TYPE "FirstWinPartStatus" AS ENUM ('waiting', 'approved', 'rejected');

CREATE TABLE "first_win_parts" (
    "id" TEXT NOT NULL,
    "build_id" TEXT,
    "name" TEXT NOT NULL,
    "solves" TEXT NOT NULL,
    "how" TEXT NOT NULL,
    "files" JSONB NOT NULL,
    "status" "FirstWinPartStatus" NOT NULL DEFAULT 'waiting',
    "uses" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "first_win_parts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "first_win_parts_build_id_name_key" ON "first_win_parts"("build_id", "name");
CREATE INDEX "first_win_parts_status_idx" ON "first_win_parts"("status");

ALTER TABLE "first_win_parts" ADD CONSTRAINT "first_win_parts_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "first_win_builds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TYPE "BusinessEntryKind" AS ENUM ('ad_spend', 'collected', 'other_cost', 'owner_hours');

CREATE TABLE "business_entries" (
    "id" TEXT NOT NULL,
    "kind" "BusinessEntryKind" NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "build_id" TEXT,
    "on" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "business_entries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "business_entries_on_idx" ON "business_entries"("on");
ALTER TABLE "business_entries" ADD CONSTRAINT "business_entries_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "first_win_builds"("id") ON DELETE SET NULL ON UPDATE CASCADE;
