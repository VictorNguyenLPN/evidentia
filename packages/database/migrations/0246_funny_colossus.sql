CREATE TABLE "legal_document_import_batches" (
	"actor_id" text NOT NULL,
	"applied_at" timestamp with time zone,
	"crawler_errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"error_message" text,
	"id" text PRIMARY KEY NOT NULL,
	"payload_sha256" text NOT NULL,
	"source_kind" text NOT NULL,
	"source_ref" text,
	"status" text DEFAULT 'staged' NOT NULL,
	"summary" jsonb NOT NULL,
	"accessed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legal_document_import_candidates" (
	"action" text NOT NULL,
	"batch_id" text NOT NULL,
	"changed_fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"expected_previous_sha256" text,
	"id" text PRIMARY KEY NOT NULL,
	"identity" text DEFAULT '' NOT NULL,
	"normalized_document" jsonb,
	"position" integer NOT NULL,
	"semantic_sha256" text,
	"source_key" text,
	"source_url" text,
	"target_document_id" text,
	"title" text DEFAULT '' NOT NULL,
	"warnings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"accessed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "legal_document_import_candidates" ADD CONSTRAINT "legal_document_import_candidates_batch_id_legal_document_import_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."legal_document_import_batches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "legal_doc_import_batches_status_created_idx" ON "legal_document_import_batches" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "legal_doc_import_batches_open_payload_idx" ON "legal_document_import_batches" USING btree ("payload_sha256") WHERE "legal_document_import_batches"."status" = 'staged';--> statement-breakpoint
CREATE INDEX "legal_doc_import_candidates_batch_pos_idx" ON "legal_document_import_candidates" USING btree ("batch_id","position");--> statement-breakpoint
CREATE INDEX "legal_doc_import_candidates_target_idx" ON "legal_document_import_candidates" USING btree ("target_document_id");