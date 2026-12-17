CREATE TABLE "admin_audit_events" (
	"action" text NOT NULL,
	"actor_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"details" jsonb,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"reason" text,
	"target" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_operations" (
	"actor_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dimensions" integer,
	"embedded" integer DEFAULT 0 NOT NULL,
	"error_code" text,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"lease_until" timestamp with time zone,
	"model" text,
	"prepared" integer DEFAULT 0 NOT NULL,
	"provider" text,
	"state" text DEFAULT 'queued' NOT NULL,
	"target" text NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "admin_audit_events_created_at_idx" ON "admin_audit_events" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "admin_audit_events_target_idx" ON "admin_audit_events" USING btree ("target","created_at");--> statement-breakpoint
CREATE INDEX "admin_operations_state_created_at_idx" ON "admin_operations" USING btree ("state","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_operations_active_target_idx" ON "admin_operations" USING btree ("kind","target") WHERE "admin_operations"."state" IN ('queued', 'running', 'pausing', 'paused', 'failed');