CREATE TABLE "conversation_shares" (
	"answer_id" text,
	"content" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text,
	"topic_id" text NOT NULL,
	"visibility" text DEFAULT 'private' NOT NULL,
	"accessed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_shares_target_unique" UNIQUE NULLS NOT DISTINCT("topic_id","answer_id")
);
--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" DROP CONSTRAINT "personal_resource_viewers_one_resource";--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" ADD COLUMN "conversation_share_id" uuid;--> statement-breakpoint
ALTER TABLE "conversation_shares" ADD CONSTRAINT "conversation_shares_answer_id_messages_id_fk" FOREIGN KEY ("answer_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_shares" ADD CONSTRAINT "conversation_shares_topic_id_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."topics"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" ADD CONSTRAINT "personal_resource_viewers_conversation_share_id_conversation_shares_id_fk" FOREIGN KEY ("conversation_share_id") REFERENCES "public"."conversation_shares"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" ADD CONSTRAINT "personal_resource_viewers_conversation_viewer_unique" UNIQUE("conversation_share_id","viewer_id","owner_id");--> statement-breakpoint
ALTER TABLE "personal_resource_viewers" ADD CONSTRAINT "personal_resource_viewers_one_resource" CHECK (num_nonnulls("personal_resource_viewers"."document_id", "personal_resource_viewers"."file_id", "personal_resource_viewers"."conversation_share_id") = 1);