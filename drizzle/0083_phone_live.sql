-- Estado da ligação em andamento no app VocallPhone (uma linha por pessoa; o app avisa e o discador do site mostra).
CREATE TABLE IF NOT EXISTS "phone_live" (
  "user_id" integer PRIMARY KEY NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "data" jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
