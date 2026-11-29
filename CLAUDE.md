# SDR Fey — guia para o Claude Code

Gestão de leads para um time de ~5 pessoas (SDR, vendedores, gestores, Adm). Dono: Ruan (fala português do Brasil; responda sempre em português, curto e direto, e seja honesto sobre o que não foi verificado).

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · Drizzle ORM · Postgres (Neon) · Vercel. Leia `AGENTS.md`: esta versão do Next tem mudanças; consulte `node_modules/next/dist/docs/` antes de usar APIs que você não conhece.

## Comandos
- `npm run dev` — servidor local (precisa de `.env.local`: `DATABASE_URL`, `SESSION_SECRET`; traga com `vercel env pull .env.local`).
- `npm run typecheck` — `tsc --noEmit`. `npm test` — vitest (os testes "banco real" precisam de um Postgres acessível por `DATABASE_URL`; use um banco de teste, nunca o de produção).
- `npm run build` — roda `scripts/setup.ts` (aplica as migrações e dados iniciais) e depois `next build`. Ou seja: **cada deploy aplica as migrações sozinho**.
- Antes de commitar: typecheck + testes + build. Commits em português, ao final: as linhas de atribuição pedidas pela sessão.

## Mapa
- `src/app/(app)/**` páginas (autenticadas), `src/app/(auth)/**` login, `src/app/api/**` rotas (cron em `api/cron/*`, agendadas em `vercel.json`).
- `src/modules/<área>/` regra de negócio e server actions (`leads`, `lists`, `sales`, `deals`, `eox`, `enrich`, `vocall`, `notifications`…). `src/config/` listas, textos e constantes (puros, sem banco, usados também no navegador).
- `src/components/` UI. `src/db/schema.ts` esquema Drizzle; `drizzle/` migrações SQL + `meta/_journal.json`.
- Tema: `theme-kit` (`glass`, `Mark`, `Tile`, `StatRow`, `Panel`) e `PageHead` com `hex`/`stats`. Novas telas seguem o cartão de vidro com cor própria, ícone-marca d'água e tile em degradê.

## Armadilhas (já nos pegaram)
- **Migrações:** o campo `when` do `_journal.json` precisa ser MAIOR que o da última migração aplicada, senão o Drizzle a ignora em silêncio. Escreva SQL idempotente à mão (`IF NOT EXISTS`); `drizzle-kit generate` já gerou desvio indevido. Última: `0077_user_eox_key`.
- **Menus, calendários e janelas:** `.card-surface` usa `backdrop-filter`, que PRENDE qualquer descendente `position: fixed` e é cortado por `overflow-hidden`. Popups vão em portal: use `components/floating.tsx` (menus/listas/calendário, ancorado ao botão) e `components/portal.tsx` (janelas, barras, painéis). Nunca ponha `absolute`/`fixed` de popup dentro de um cartão. Ao mover para portal, o "clicar fora" não pode fechar por clique dentro do portal.
- **Docks laterais** (CNPJ e EOX): os dois ficam `pointer-events-none`; só o botão e o painel aberto recebem clique, senão um cobre o outro.
- **Postgres local** cai entre chamadas no ambiente de nuvem: religue antes de rodar testes.

## Domínios importantes
- **Shufflers** (Prospecção em `/atender`, Vendas em `/shuffler-vendas`): `claimNext`/`claimInactive` sorteiam; se a pessoa tem lista ativa, o próximo sai DELA. Lead atendido/descartado (ou trabalhado no Vendas) sai da lista (`leaveLists`); pular/devolver mantém. Cartas de lista: a do meio fica na frente.
- **Contatos:** `lead_channels` (`wrong` = inválido; `check_number` = "Conferir número", marca para revisar sem invalidar). Resultados de toque em `config/touches.ts`, menu em `components/result-menu.tsx`.
- **Tags de contato automáticas:** `telefone_errado`, `email_errado`, `dados_errados` e `contabilidade` são `autoOnly`: nascem dos contatos (`modules/tags/contact-tags.ts` → `syncContactTags`, chamado ao resolver toque, marcar errado e salvar atendimento). Resultado "É da contabilidade" (`accountant`) deixa o contato inválido sem apagar. "Sem contato" é sugerido no passo 5 só pelo resultado das LIGAÇÕES. Tag `cliente` ("Já é cliente") reservada para a futura lista de Clientes.
- **Atalhos do lead:** `components/lead-links.tsx` (EOX, Salesforce, site, redes) mostra só o que está salvo, nunca botão vazio.
- **EOX** (CRM Vtiger em fey.vocallcontact.com.br; webservice getchallenge + login md5, query, describe). Campos reais da conta: `cnpj`, `id_erp_original` (ID EOX), `accountname`, etc. `healConfig` troca campo configurado inexistente por esses. `leads.eoxId` = número do cadastro (record, ≥7 dígitos, abre o perfil e vira `parent_id`); `eoxCode` = ID EOX (ERP); botão EOX só aparece com `eoxId` válido. Consulta em `src/modules/eox/consult*.ts`: lista de filas em `config/eox-lists.ts`, consulta contínua roda no navegador de quem iniciou (dock) até o Adm parar; lead pesquisado (`eoxCheckedAt`) não volta à fila, só por repesquisa ("Atualizar leads EOX (todos)", listas por idade, botão "Repesquisar" no lead). Admin → Consulta EOX tem "Testar um cliente".
- **Acesso à EOX por pessoa:** `users.eoxUsername` + `eoxKeyEnc` (AES-GCM, `modules/eox/user-key.ts`), formulário em Minha conta (`my-eox-form.tsx`), conferido na EOX ao salvar. Ainda NÃO usado para nada: serve para tentar salvar Atendimento pelo webservice em nome da pessoa. Admin → Consulta EOX → "Verificar módulo Atendimentos" diz se a API enxerga o módulo e quais campos pede (não verificado contra a EOX real).
- **Consulta de CNPJ** (enriquecimento BrasilAPI/ReceitaWS/etc.): `src/modules/enrich`, dock próprio.
- **VocallPhone/EOX na ligação:** `src/modules/vocall`, `components/vocall-provider.tsx`; link de qualificação usa `parent_id` = cadastro da EOX.

- **Tarefas** (`tasks`, `modules/tasks`, `config/tasks.ts`): tipos em `TASK_KEYS` (sem "qualificar": a qualificação na EOX é feita na hora, após a ligação). Vínculos opcionais `dealId/quoteId/visitId/personId/touchId` (validados em `createTaskAction`). Criar: lista de Tarefas, `TaskForLead` (ficha, negociação, Dial Burner), `QuickTasks` (atendimento), discador, scripts. Conclusão automática: ligação atendida fecha "ligar"; visita agendada fecha "visita" (`completeLeadTasks`); cotação nova fecha "cotacao" e agenda "Cobrar retorno" (`onQuoteCreated`).
- **Dial Burner** (`modules/burner`, `components/dial-burner.tsx` = `BurnerEngine` global montado no layout + página `DialBurner`, `burner-hero.tsx` tela inicial, `lib/burner-store.ts` estado compartilhado, `burner-phone.tsx`, `call-stage.tsx`): sorteia como o Shuffler e liga em sequência EM SEGUNDO PLANO (barra no rodapé; painel cheio opcional; botão no discador flutuante) até a pessoa parar. "Atendeu" abre o atendimento na etapa Ligação (`lib/burn-handoff.ts`); vindo do burner a ordem é Ligação → E-mail → WhatsApp → Finalizar e, ao finalizar/descartar/pular, volta ao burner que retoma com o placar (`markBurnResume`/`takeBurnResume`). Parar/Salvar e parar encerram a rodada. Toda ação vai ao Registro (`burnLogAction`).

- **Importar/Exportar:** importação de leads em `modules/import` (`columns.ts` apelidos, `fields.ts` nomes/dicas, `leads-parse/apply`, guia em `config/import-guide.ts`, modelo em `import-form.tsx`). Exportação: `config/export-spec.ts` (colunas/filtros) + `modules/export/sql.ts` (expressões); um teste exige que andem juntos e roda todas as bases no banco. Campo novo no lead ou tabela nova de dados: acrescentar nos dois lados e na permissão `export.<base>`.

- **Negociações (avisos e previsão):** `dealAlerts` (`modules/deals/queries.ts`) calcula avisos na hora: retorno vencido, tarefa atrasada, cobrança de cotação em cadência (prazo = `deal_quote_chase_days` + tentativas × `deal_chase_gap_days`; após `deal_chase_max` vira "silencio"), parado. `noNext` = aberta sem retorno nem tarefa. `stageSince` = dias na etapa. Tudo ajustável em Admin → Parâmetros, inclusive a chance de fechar por etapa (`deal_prob_*`, previsão ponderada em `modules/deals/summary.ts`, que também faz o resumo por vendedor e o relatório de perdas). Motivos de perda em lista fixa (`LOST_REASONS` em `config/deals.ts`, gravados como "Motivo — observação"; texto antigo vira "Outro motivo"). "Meu dia" = escopo `hoje` (`urgency` em `deal-filters.ts`). Quadro: arrastar OU "Mover para" no cartão. Planilha = tabela ordenável (`deal-sheet.tsx`).
- **Telas cheias (FitScreen/AmbientFlag):** as telas iniciais dos shufflers e Dial Burner cabem numa tela só (`html[data-fit]`); a chuva do fundo do atendimento é `ShuffleAmbient` (atrás dos painéis).
- **Mapa do lead:** a busca padrão é só rua, número, cidade e UF; "Adicionar nome na pesquisa" põe o nome fantasia e "Salvar assim" grava em `leads.mapQuery`.

## Não verificado
APIs externas reais (EOX, VocallPhone, BrasilAPI) nunca puderam ser testadas do ambiente de nuvem; só com respostas simuladas. Diga isso ao relatar mudanças nelas. Também sem teste real: arrastar/"Mover para" em celular e o mapa escuro (sem mapas no ambiente). Arquivos sem uso conhecido: `components/call-result-menu.tsx`, `role-permissions.tsx`.
