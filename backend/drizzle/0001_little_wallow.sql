ALTER TABLE "enrollments" ADD COLUMN "startedAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "expiresAt" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "draftAnswers" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "quizzes" ADD COLUMN "timeLimitMinutes" integer;