-- App VocallPhone: o que cada computador informa e as versões publicadas pelo Adm.
ALTER TABLE "phone_keys" ADD COLUMN IF NOT EXISTS "last_build" integer;
--> statement-breakpoint
ALTER TABLE "phone_keys" ADD COLUMN IF NOT EXISTS "last_version" text;
--> statement-breakpoint
ALTER TABLE "phone_keys" ADD COLUMN IF NOT EXISTS "last_info" jsonb;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "phone_releases" (
  "id" serial PRIMARY KEY NOT NULL,
  "build" integer NOT NULL,
  "sha256" text NOT NULL,
  "size" integer NOT NULL,
  "notes" text,
  "active" boolean DEFAULT true NOT NULL,
  "ready" boolean DEFAULT false NOT NULL,
  "created_by" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "phone_releases_build_uq" ON "phone_releases" ("build");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "phone_release_chunks" (
  "release_id" integer NOT NULL REFERENCES "phone_releases"("id") ON DELETE CASCADE,
  "idx" integer NOT NULL,
  "data" bytea NOT NULL,
  PRIMARY KEY ("release_id", "idx")
);
