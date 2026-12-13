CREATE TABLE "document_share_viewers" (
	"share_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	CONSTRAINT "document_share_viewers_user_id_share_id_pk" PRIMARY KEY("user_id","share_id")
);
--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" ADD COLUMN "access_level" text DEFAULT 'view' NOT NULL;--> statement-breakpoint
ALTER TABLE "document_share_viewers" ADD CONSTRAINT "document_share_viewers_share_id_document_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."document_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_share_viewers" ADD CONSTRAINT "document_share_viewers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "document_share_viewers_share_id_idx" ON "document_share_viewers" USING btree ("share_id");--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" ADD CONSTRAINT "personal_resource_viewers_access_level_check" CHECK ("personal_resource_viewers"."access_level" = 'view' OR ("personal_resource_viewers"."access_level" = 'edit' AND "personal_resource_viewers"."document_id" IS NOT NULL));