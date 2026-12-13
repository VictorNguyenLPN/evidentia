CREATE TABLE "file_share_viewers" (
	"user_id" text NOT NULL,
	"share_id" text NOT NULL,
	CONSTRAINT "file_share_viewers_user_id_share_id_pk" PRIMARY KEY("user_id","share_id")
);
--> statement-breakpoint
ALTER TABLE "file_share_viewers" ADD CONSTRAINT "file_share_viewers_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_share_viewers" ADD CONSTRAINT "file_share_viewers_share_id_file_shares_id_fk" FOREIGN KEY ("share_id") REFERENCES "public"."file_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_share_viewers_share_id_idx" ON "file_share_viewers" USING btree ("share_id");