-- Cada ligação guarda o sourceuuid (id da chamada na central) para poder qualificar depois, e quando foi qualificada.
ALTER TABLE "call_log" ADD COLUMN IF NOT EXISTS "source_uuid" text;
ALTER TABLE "call_log" ADD COLUMN IF NOT EXISTS "qualified_at" timestamp with time zone;
