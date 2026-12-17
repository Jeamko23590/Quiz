CREATE TABLE "ip_blocklist" (
	"ipAddress" text PRIMARY KEY NOT NULL,
	"userId" uuid NOT NULL,
	"blockedBy" uuid NOT NULL,
	"createdAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_ips" (
	"userId" uuid NOT NULL,
	"ipAddress" text NOT NULL,
	"lastSeenAt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ip_blocklist" ADD CONSTRAINT "ip_blocklist_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ip_blocklist" ADD CONSTRAINT "ip_blocklist_blockedBy_users_id_fk" FOREIGN KEY ("blockedBy") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_ips" ADD CONSTRAINT "user_ips_userId_users_id_fk" FOREIGN KEY ("userId") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "user_ip_unique" ON "user_ips" USING btree ("userId","ipAddress");