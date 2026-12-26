-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "seat_status" AS ENUM ('available', 'held', 'occupied', 'blocked');

-- CreateEnum
CREATE TYPE "card_status" AS ENUM ('active', 'blocked');

-- CreateEnum
CREATE TYPE "session_status" AS ENUM ('active', 'on_break', 'ended');

-- CreateEnum
CREATE TYPE "session_end_reason" AS ENUM ('exit_tap', 'break_expired', 'staff_release', 'closing_time');

-- CreateEnum
CREATE TYPE "waitlist_status" AS ENUM ('waiting', 'offered', 'fulfilled', 'expired', 'cancelled');

-- CreateEnum
CREATE TYPE "gate_event_type" AS ENUM ('entry', 'exit', 'break');

-- CreateEnum
CREATE TYPE "actor_type" AS ENUM ('student', 'staff', 'admin', 'gate', 'system');

-- CreateTable
CREATE TABLE "students" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "student_no" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "preferred_level" SMALLINT,
    "preferred_zone" CHAR(1),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cards" (
    "id" SERIAL NOT NULL,
    "uid" TEXT NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "card_status" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seats" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "level" SMALLINT NOT NULL,
    "zone" CHAR(1) NOT NULL,
    "number" SMALLINT NOT NULL,
    "status" "seat_status" NOT NULL DEFAULT 'available',

    CONSTRAINT "seats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "student_id" UUID NOT NULL,
    "seat_id" INTEGER NOT NULL,
    "status" "session_status" NOT NULL DEFAULT 'active',
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "expected_end_at" TIMESTAMPTZ(3) NOT NULL,
    "break_ends_at" TIMESTAMPTZ(3),
    "overstay_flagged_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),
    "end_reason" "session_end_reason",

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waitlist" (
    "id" SERIAL NOT NULL,
    "student_id" UUID NOT NULL,
    "status" "waitlist_status" NOT NULL DEFAULT 'waiting',
    "joined_at" TIMESTAMPTZ(3) NOT NULL,
    "offered_seat_id" INTEGER,
    "offer_expires_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),

    CONSTRAINT "waitlist_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gate_events" (
    "id" SERIAL NOT NULL,
    "event_id" UUID NOT NULL,
    "gate_id" TEXT NOT NULL,
    "type" "gate_event_type" NOT NULL,
    "card_uid" TEXT NOT NULL,
    "student_id" UUID,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3) NOT NULL,
    "outcome" TEXT,
    "response" JSONB,

    CONSTRAINT "gate_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log" (
    "id" SERIAL NOT NULL,
    "action" TEXT NOT NULL,
    "actor_type" "actor_type" NOT NULL,
    "actor_id" TEXT,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "details" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gate_devices" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "key_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gate_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "students_student_no_key" ON "students"("student_no");

-- CreateIndex
CREATE UNIQUE INDEX "cards_uid_key" ON "cards"("uid");

-- CreateIndex
CREATE INDEX "cards_student_id_idx" ON "cards"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "seats_code_key" ON "seats"("code");

-- CreateIndex
CREATE UNIQUE INDEX "seats_level_zone_number_key" ON "seats"("level", "zone", "number");

-- CreateIndex
CREATE INDEX "sessions_student_id_started_at_idx" ON "sessions"("student_id", "started_at");

-- CreateIndex
CREATE INDEX "sessions_seat_id_started_at_idx" ON "sessions"("seat_id", "started_at");

-- CreateIndex
CREATE INDEX "waitlist_student_id_idx" ON "waitlist"("student_id");

-- CreateIndex
CREATE INDEX "waitlist_status_id_idx" ON "waitlist"("status", "id");

-- CreateIndex
CREATE UNIQUE INDEX "gate_events_event_id_key" ON "gate_events"("event_id");

-- CreateIndex
CREATE INDEX "gate_events_card_uid_gate_id_type_occurred_at_idx" ON "gate_events"("card_uid", "gate_id", "type", "occurred_at");

-- CreateIndex
CREATE INDEX "gate_events_student_id_idx" ON "gate_events"("student_id");

-- CreateIndex
CREATE INDEX "audit_log_entity_type_entity_id_idx" ON "audit_log"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_log_created_at_idx" ON "audit_log"("created_at");

-- AddForeignKey
ALTER TABLE "cards" ADD CONSTRAINT "cards_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_seat_id_fkey" FOREIGN KEY ("seat_id") REFERENCES "seats"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist" ADD CONSTRAINT "waitlist_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist" ADD CONSTRAINT "waitlist_offered_seat_id_fkey" FOREIGN KEY ("offered_seat_id") REFERENCES "seats"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_gate_id_fkey" FOREIGN KEY ("gate_id") REFERENCES "gate_devices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_events" ADD CONSTRAINT "gate_events_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Rules enforced by the database itself. Prisma cannot express these.
-- ---------------------------------------------------------------------------

-- Rule 1: one active session per student and per seat. A session on a break still counts.
CREATE UNIQUE INDEX "sessions_one_open_per_student" ON "sessions" ("student_id") WHERE "ended_at" IS NULL;
CREATE UNIQUE INDEX "sessions_one_open_per_seat" ON "sessions" ("seat_id") WHERE "ended_at" IS NULL;

-- Finds the k-th earliest expected end time for the waitlist ETA.
CREATE INDEX "sessions_open_by_expected_end" ON "sessions" ("expected_end_at") WHERE "ended_at" IS NULL;

-- A student queues once, and a held seat is promised to one student.
CREATE UNIQUE INDEX "waitlist_one_open_per_student" ON "waitlist" ("student_id") WHERE "status" IN ('waiting', 'offered');
CREATE UNIQUE INDEX "waitlist_one_offer_per_seat" ON "waitlist" ("offered_seat_id") WHERE "status" = 'offered';

-- Columns that must agree with each other.
ALTER TABLE "sessions"
  ADD CONSTRAINT "sessions_end_after_start" CHECK ("expected_end_at" > "started_at"),
  ADD CONSTRAINT "sessions_ended_has_time_and_reason" CHECK (
    ("status" = 'ended') = ("ended_at" IS NOT NULL) AND ("ended_at" IS NULL) = ("end_reason" IS NULL)
  ),
  ADD CONSTRAINT "sessions_break_has_deadline" CHECK ("status" <> 'on_break' OR "break_ends_at" IS NOT NULL);

ALTER TABLE "waitlist"
  ADD CONSTRAINT "waitlist_offer_has_seat_and_deadline" CHECK (
    "status" <> 'offered' OR ("offered_seat_id" IS NOT NULL AND "offer_expires_at" IS NOT NULL)
  );

ALTER TABLE "seats"
  ADD CONSTRAINT "seats_code_matches_location" CHECK (
    "code" = 'L' || "level" || '-' || "zone" || '-' || lpad("number"::text, 3, '0')
  );
