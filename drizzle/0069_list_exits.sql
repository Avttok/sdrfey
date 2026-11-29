CREATE TABLE IF NOT EXISTS "lead_list_exits" (
  "id" serial PRIMARY KEY NOT NULL,
  "list_id" integer NOT NULL REFERENCES "lead_lists"("id") ON DELETE CASCADE,
  "lead_id" integer NOT NULL,
  "outcome" text NOT NULL,
  "at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "lead_list_exits_list_idx" ON "lead_list_exits" ("list_id");
