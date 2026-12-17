ALTER TABLE "enrollments" ADD COLUMN "questionIndex" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "questionStartedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "questionTimeLimitMinutes" integer;--> statement-breakpoint
UPDATE "enrollments" SET "questionStartedAt" = "startedAt",
"questionTimeLimitMinutes" = CASE WHEN "expiresAt" IS NOT NULL THEN GREATEST(1, CEIL(EXTRACT(EPOCH FROM ("expiresAt" - "startedAt")) / 60)::integer) ELSE NULL END
WHERE "startedAt" IS NOT NULL;
