-- Registros do app VocallPhone enviados ao servidor (o Adm baixa o relatório). Guardados por 14 dias.
CREATE TABLE IF NOT EXISTS "phone_logs" (
  "id" bigserial PRIMARY KEY NOT NULL,
  "user_id" integer NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "key_id" integer,
  "build" integer,
  "session" text,
  "at_ms" bigint NOT NULL,
  "win" text,
  "kind" text NOT NULL,
  "msg" text NOT NULL,
  "received_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "phone_logs_user_at_idx" ON "phone_logs" ("user_id", "at_ms");
CREATE INDEX IF NOT EXISTS "phone_logs_received_idx" ON "phone_logs" ("received_at");
