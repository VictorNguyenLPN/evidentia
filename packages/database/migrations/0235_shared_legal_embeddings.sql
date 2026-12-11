CREATE TABLE "legal_document_embeddings" (
	"chunk_id" text NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"embedding" vector NOT NULL,
	"dimensions" integer GENERATED ALWAYS AS (vector_dims(embedding)) STORED NOT NULL,
	CONSTRAINT "legal_document_embeddings_chunk_id_provider_model_dimensions_pk" PRIMARY KEY("chunk_id","provider","model","dimensions")
);
--> statement-breakpoint
ALTER TABLE "legal_document_embeddings" ADD CONSTRAINT "legal_document_embeddings_chunk_id_legal_document_chunks_id_fk" FOREIGN KEY ("chunk_id") REFERENCES "public"."legal_document_chunks"("id") ON DELETE cascade ON UPDATE no action;