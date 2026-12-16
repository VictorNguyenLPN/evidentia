CREATE TABLE "managed_ai_settings" (
	"id" integer PRIMARY KEY NOT NULL,
	"provider_routing_enabled" boolean DEFAULT false NOT NULL,
	CONSTRAINT "managed_ai_settings_singleton" CHECK ("managed_ai_settings"."id" = 1)
);
