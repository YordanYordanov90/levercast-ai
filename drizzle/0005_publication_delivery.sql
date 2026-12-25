CREATE TYPE "public"."delivery_outcome" AS ENUM('in_progress', 'confirmed', 'failed', 'uncertain');--> statement-breakpoint
CREATE TABLE "publication_destinations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"publication_request_id" uuid NOT NULL,
	"platform" "social_platform" NOT NULL,
	"outcome" "delivery_outcome" DEFAULT 'in_progress' NOT NULL,
	"sent_text" text NOT NULL,
	"provider_payload" jsonb,
	"error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "publication_requests" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"content_fingerprint" text NOT NULL,
	"linkedin_account_id" text,
	"twitter_account_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "publication_destinations" ADD CONSTRAINT "publication_destinations_publication_request_id_publication_requests_id_fk" FOREIGN KEY ("publication_request_id") REFERENCES "public"."publication_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publication_requests" ADD CONSTRAINT "publication_requests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "publication_requests" ADD CONSTRAINT "publication_requests_post_id_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "publication_destinations_request_platform_unique" ON "publication_destinations" USING btree ("publication_request_id","platform");--> statement-breakpoint
CREATE INDEX "publication_requests_user_post_idx" ON "publication_requests" USING btree ("user_id","post_id");