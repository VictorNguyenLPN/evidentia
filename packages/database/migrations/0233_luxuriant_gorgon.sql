CREATE TABLE "legal_document_chunks" (
	"id" text PRIMARY KEY NOT NULL,
	"document_id" text NOT NULL,
	"index" integer NOT NULL,
	"text" text NOT NULL,
	"metadata" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "legal_documents" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"identity" text NOT NULL,
	"issue_date" text,
	"effect_date" text,
	"effect_status" text,
	"source_url" text NOT NULL,
	"source_sha256" text NOT NULL,
	"body" jsonb NOT NULL,
	"metadata" jsonb NOT NULL,
	"warning_count" integer NOT NULL,
	"accessed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "legal_document_chunks" ADD CONSTRAINT "legal_document_chunks_document_id_legal_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."legal_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "legal_document_chunks_document_id_idx" ON "legal_document_chunks" USING btree ("document_id");