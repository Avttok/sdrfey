ALTER TABLE "contact_events" ADD COLUMN IF NOT EXISTS "ring_sec" integer;
--> statement-breakpoint
ALTER TABLE "contact_events" ADD COLUMN IF NOT EXISTS "end_cause" text;
--> statement-breakpoint
ALTER TABLE "contact_events" ADD COLUMN IF NOT EXISTS "recording" text;
