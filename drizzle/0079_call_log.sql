-- Toda ligação feita pelo discador, com ou sem lead (o total que bate com a EOX).
CREATE TABLE IF NOT EXISTS "call_log" (
  "id" serial PRIMARY KEY NOT NULL,
  "user_id" integer REFERENCES "users"("id") ON DELETE SET NULL,
  "lead_id" integer REFERENCES "leads"("id") ON DELETE SET NULL,
  "target" text NOT NULL,
  "started_ms" bigint NOT NULL,
  "started_at" timestamp with time zone NOT NULL,
  "answered" boolean DEFAULT false NOT NULL,
  "ring_sec" integer,
  "talk_sec" integer,
  "duration_sec" integer,
  "end_cause" text,
  "ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "call_log_user_started_uq" ON "call_log" ("user_id", "started_ms");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "call_log_started_idx" ON "call_log" ("started_at");
