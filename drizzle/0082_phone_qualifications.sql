-- Tentativas de qualificação feitas pelo app/site: pedido, resposta da EOX e nº de tentativas.
CREATE TABLE IF NOT EXISTS "phone_qualifications" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "lead_id" integer REFERENCES "leads"("id") ON DELETE SET NULL,
  "touch_id" integer,
  "target" text,
  "record" text,
  "payload" jsonb NOT NULL,
  "status" text DEFAULT 'enviando' NOT NULL,
  "error" text,
  "attempts" integer DEFAULT 0 NOT NULL,
  "via" text DEFAULT 'app' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "phone_qual_user_idx" ON "phone_qualifications" ("user_id", "created_at");
