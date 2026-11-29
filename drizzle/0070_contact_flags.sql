ALTER TABLE "lead_channels" ADD COLUMN IF NOT EXISTS "chat_link" text;
--> statement-breakpoint
ALTER TABLE "lead_channels" ADD COLUMN IF NOT EXISTS "no_whatsapp" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION lead_channels_contab() RETURNS trigger AS $$ BEGIN IF NEW.kind = 'email' AND NEW.value ILIKE '%contab%' THEN NEW.wrong := true; END IF; RETURN NEW; END $$ LANGUAGE plpgsql;
--> statement-breakpoint
DROP TRIGGER IF EXISTS lead_channels_contab_trg ON lead_channels;
--> statement-breakpoint
CREATE TRIGGER lead_channels_contab_trg BEFORE INSERT OR UPDATE OF value, kind ON lead_channels FOR EACH ROW EXECUTE FUNCTION lead_channels_contab();
--> statement-breakpoint
UPDATE lead_channels SET wrong = true WHERE kind = 'email' AND value ILIKE '%contab%' AND NOT wrong;
