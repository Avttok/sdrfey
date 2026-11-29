ALTER TABLE "carriers" ADD COLUMN IF NOT EXISTS "around_pct" double precision;
--> statement-breakpoint
ALTER TABLE "carriers" ADD COLUMN IF NOT EXISTS "around_days" integer;
