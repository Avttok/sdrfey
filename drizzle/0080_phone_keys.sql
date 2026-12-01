-- Chaves do VocallPhone (app do computador): uma ou mais por pessoa; guardamos só o hash.
CREATE TABLE IF NOT EXISTS "phone_keys" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "key_hash" text NOT NULL,
  "label" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_used_at" timestamp with time zone,
  "revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "phone_keys_hash_uq" ON "phone_keys" ("key_hash");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "phone_keys_user_idx" ON "phone_keys" ("user_id");
