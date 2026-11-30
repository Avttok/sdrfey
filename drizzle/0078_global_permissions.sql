-- Dial Burner nasce "em teste": só o Adm vê até ser liberado em Admin → Recursos em teste.
INSERT INTO "settings" ("key", "value") VALUES ('permission_global', '{"tab.dial_burner":"admin","tab.dial_burner_vendas":"admin"}'::jsonb) ON CONFLICT ("key") DO NOTHING;
