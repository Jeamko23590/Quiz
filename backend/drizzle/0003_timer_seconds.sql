ALTER TABLE "quizzes" RENAME COLUMN "timeLimitMinutes" TO "timeLimitSeconds";--> statement-breakpoint
ALTER TABLE "enrollments" RENAME COLUMN "questionTimeLimitMinutes" TO "questionTimeLimitSeconds";--> statement-breakpoint
UPDATE "quizzes" SET "timeLimitSeconds" = "timeLimitSeconds" * 60 WHERE "timeLimitSeconds" IS NOT NULL;--> statement-breakpoint
UPDATE "enrollments" SET "questionTimeLimitSeconds" = "questionTimeLimitSeconds" * 60 WHERE "questionTimeLimitSeconds" IS NOT NULL;
