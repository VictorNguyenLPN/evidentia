CREATE TABLE "personal_resource_viewers" (
	"document_id" varchar(255),
	"file_id" text,
	"owner_id" text NOT NULL,
	"viewer_id" text NOT NULL,
	CONSTRAINT "personal_resource_viewers_document_viewer_unique" UNIQUE("document_id","viewer_id","owner_id"),
	CONSTRAINT "personal_resource_viewers_file_viewer_unique" UNIQUE("file_id","viewer_id","owner_id"),
	CONSTRAINT "personal_resource_viewers_one_resource" CHECK (num_nonnulls("personal_resource_viewers"."document_id", "personal_resource_viewers"."file_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" ADD CONSTRAINT "personal_resource_viewers_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" ADD CONSTRAINT "personal_resource_viewers_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" ADD CONSTRAINT "personal_resource_viewers_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" ADD CONSTRAINT "personal_resource_viewers_viewer_id_users_id_fk" FOREIGN KEY ("viewer_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "personal_resource_viewers_viewer_idx" ON "personal_resource_viewers" USING btree ("viewer_id");--> statement-breakpoint
CREATE INDEX "personal_resource_viewers_owner_idx" ON "personal_resource_viewers" USING btree ("owner_id");