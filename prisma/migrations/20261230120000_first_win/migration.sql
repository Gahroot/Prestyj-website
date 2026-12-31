-- CreateEnum
CREATE TYPE "FirstWinStatus" AS ENUM ('interviewing', 'brief_ready', 'confirmed', 'files_ready', 'booked', 'building', 'ready', 'revealed', 'failed', 'not_a_fit', 'expired');

-- CreateEnum
CREATE TYPE "FirstWinRevealState" AS ENUM ('none', 'open_requested', 'open', 'close_requested', 'closed');

-- CreateTable
CREATE TABLE "first_win_builds" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "status" "FirstWinStatus" NOT NULL DEFAULT 'interviewing',
    "version" INTEGER NOT NULL DEFAULT 0,
    "turns" JSONB NOT NULL DEFAULT '[]',
    "ai_calls" INTEGER NOT NULL DEFAULT 0,
    "contact" JSONB,
    "email" TEXT,
    "contact_saved_at" TIMESTAMP(3),
    "attribution" JSONB NOT NULL DEFAULT '{}',
    "brief" JSONB,
    "fit_reasons" JSONB NOT NULL DEFAULT '[]',
    "confirmed_at" TIMESTAMP(3),
    "files_consent_at" TIMESTAMP(3),
    "files_deleted_at" TIMESTAMP(3),
    "crm_sent_at" TIMESTAMP(3),
    "free_build_key" TEXT,
    "booking_uid" TEXT,
    "booking_verified_at" TIMESTAMP(3),
    "call_at" TIMESTAMP(3),
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "first_claimed_at" TIMESTAMP(3),
    "runner_id" TEXT,
    "lease_token_hash" TEXT,
    "lease_expires_at" TIMESTAMP(3),
    "heartbeat_at" TIMESTAMP(3),
    "stage" TEXT,
    "stage_note" TEXT,
    "cancel_requested" BOOLEAN NOT NULL DEFAULT false,
    "completed_at" TIMESTAMP(3),
    "summary" TEXT,
    "checks" JSONB NOT NULL DEFAULT '[]',
    "error" TEXT,
    "private_url" TEXT,
    "reveal_state" "FirstWinRevealState" NOT NULL DEFAULT 'none',
    "public_url" TEXT,
    "revealed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "first_win_builds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "first_win_files" (
    "id" TEXT NOT NULL,
    "build_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "about" TEXT NOT NULL DEFAULT '',
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "first_win_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "first_win_rate_limits" (
    "key" TEXT NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "first_win_rate_limits_pkey" PRIMARY KEY ("key","window_start")
);

-- CreateIndex
CREATE UNIQUE INDEX "first_win_builds_token_hash_key" ON "first_win_builds"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "first_win_builds_free_build_key_key" ON "first_win_builds"("free_build_key");

-- CreateIndex
CREATE INDEX "first_win_builds_status_call_at_idx" ON "first_win_builds"("status", "call_at");

-- CreateIndex
CREATE INDEX "first_win_builds_lease_expires_at_idx" ON "first_win_builds"("lease_expires_at");

-- CreateIndex
CREATE INDEX "first_win_builds_created_at_idx" ON "first_win_builds"("created_at");

-- CreateIndex
CREATE INDEX "first_win_files_build_id_idx" ON "first_win_files"("build_id");

-- CreateIndex
CREATE INDEX "first_win_files_expires_at_idx" ON "first_win_files"("expires_at");

-- CreateIndex
CREATE INDEX "first_win_rate_limits_window_start_idx" ON "first_win_rate_limits"("window_start");

-- AddForeignKey
ALTER TABLE "first_win_files" ADD CONSTRAINT "first_win_files_build_id_fkey" FOREIGN KEY ("build_id") REFERENCES "first_win_builds"("id") ON DELETE CASCADE ON UPDATE CASCADE;

