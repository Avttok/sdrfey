ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "eox_username" text;
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "eox_key_enc" text;
