ALTER TABLE "ai_models" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_providers" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_models_managed_id_provider_id_unique" ON "ai_models" USING btree ("id","provider_id") WHERE ("ai_models"."user_id" is null and "ai_models"."workspace_id" is null);--> statement-breakpoint
CREATE UNIQUE INDEX "ai_providers_managed_id_unique" ON "ai_providers" USING btree ("id") WHERE ("ai_providers"."user_id" is null and "ai_providers"."workspace_id" is null);--> statement-breakpoint
ALTER TABLE "ai_models" ADD CONSTRAINT "ai_models_scope_check" CHECK (("ai_models"."user_id" is not null or "ai_models"."workspace_id" is null));--> statement-breakpoint
ALTER TABLE "ai_providers" ADD CONSTRAINT "ai_providers_scope_check" CHECK (("ai_providers"."user_id" is not null or "ai_providers"."workspace_id" is null));