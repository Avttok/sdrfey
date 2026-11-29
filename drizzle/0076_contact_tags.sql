ALTER TABLE "lead_channels" ADD COLUMN IF NOT EXISTS "accountant" boolean NOT NULL DEFAULT false;
UPDATE "tags" SET "label" = 'Em contato' WHERE "group_key" = 'situacao' AND "key" = 'conversando' AND "label" = 'Conversando';
UPDATE "tags" SET "label" = 'Já é cliente' WHERE "group_key" = 'situacao' AND "key" = 'cliente' AND "label" = 'Cliente';
UPDATE "tags" SET "auto_only" = true WHERE "group_key" = 'situacao' AND "key" IN ('contabilidade', 'telefone_errado', 'email_errado', 'dados_errados');
