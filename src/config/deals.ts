import type { DealStage } from "@/db/schema";

/** Etapas da negociação: nome, cor e o que significa. Mude aqui e a tela inteira acompanha. */
export const STAGE_META: Record<DealStage, { label: string; color: string; hint: string }> = {
  novo: { label: "Novo", color: "#3b82f6", hint: "Repassado pelo SDR, ainda sem contato do vendedor" },
  contato: { label: "Em contato", color: "#8b5cf6", hint: "Vendedor já falou com o cliente" },
  cotacao: { label: "Cotação enviada", color: "#f59e0b", hint: "Aguardando resposta da cotação" },
  negociacao: { label: "Negociando", color: "#06b6d4", hint: "Ajustando condições para fechar" },
  ganho: { label: "Faturado", color: "#22c55e", hint: "Venda faturada" },
  perdido: { label: "Perdida", color: "#ef4444", hint: "Negócio perdido" },
};

/** Etapas que o vendedor escolhe à mão. "Negociando" ficou só para negociações antigas: aparece junto de "Cotação enviada". */
export const OPEN_STAGES: DealStage[] = ["novo", "contato", "cotacao"];
/** Colunas do quadro: as três abertas e, no fim, o que já foi faturado no mês. */
export const BOARD_COLUMNS: { key: "novo" | "contato" | "cotacao" | "ganho"; stages: DealStage[] }[] = [
  { key: "novo", stages: ["novo"] },
  { key: "contato", stages: ["contato"] },
  { key: "cotacao", stages: ["cotacao", "negociacao"] },
  { key: "ganho", stages: ["ganho"] },
];

/** Regras dos avisos (em horas/dias). Ajuste aqui. */
export const ALERT_RULES = {
  /** Negociação já com vendedor, ainda "Novo": o contato é na hora, então atrasa depois de… */
  newUntouchedHours: 2,
  /** Sem dono no grupo dos vendedores há mais de… */
  poolHours: 1,
  /** Cotação sem resposta: cobrar depois de… dias. */
  quoteChaseDays: 2,
  /** Em contato/negociando sem nenhum contato há… dias. */
  staleDays: 3,
  /** Quando manda a cotação, o retorno é agendado automaticamente para daqui a… dias. */
  defaultFollowupDays: 2,
} as const;

/**
 * Motivos de perda (lista fixa, no modelo do Agendor): "interno" é o que a equipe controla, "externo" o que não.
 * Fica gravado como "Motivo" ou "Motivo — observação" em deals.lost_reason; texto antigo (livre) conta como "Outro".
 */
export const LOST_REASONS: { label: string; kind: "interno" | "externo"; hint: string }[] = [
  { label: "Concorrente com proposta melhor", kind: "externo", hint: "Preço, prazo ou condição de outro fornecedor" },
  { label: "Sem resposta do cliente", kind: "externo", hint: "Sumiu depois da cotação" },
  { label: "Problema financeiro do cliente", kind: "externo", hint: "Sem orçamento ou crédito" },
  { label: "Cenário econômico ou sazonalidade", kind: "externo", hint: "Mercado fraco ou fora de época" },
  { label: "Cliente adiou a compra", kind: "externo", hint: "Volta mais tarde" },
  { label: "Falta de follow-up", kind: "interno", hint: "Não cobramos a tempo" },
  { label: "Lead mal qualificado", kind: "interno", hint: "Nunca foi uma oportunidade real" },
  { label: "Não entendemos a necessidade", kind: "interno", hint: "Cotação ou oferta fora do que o cliente precisava" },
  { label: "Atendimento ou prazo de entrega", kind: "interno", hint: "Demora, falha de comunicação ou entrega" },
];
export const LOST_OTHER = "Outro motivo";
/** Separa o texto gravado em motivo da lista + observação. Texto livre antigo vira "Outro motivo" com o texto na observação. */
export function parseLost(raw: string | null | undefined): { label: string; kind: "interno" | "externo" | "outro"; note: string } {
  const t = (raw ?? "").trim();
  if (!t) return { label: "Sem motivo", kind: "outro", note: "" };
  for (const r of LOST_REASONS) if (t === r.label || t.startsWith(`${r.label} — `)) return { label: r.label, kind: r.kind, note: t.slice(r.label.length + 3).trim() };
  if (t === LOST_OTHER || t.startsWith(`${LOST_OTHER} — `)) return { label: LOST_OTHER, kind: "outro", note: t.slice(LOST_OTHER.length + 3).trim() };
  return { label: LOST_OTHER, kind: "outro", note: t };
}

/** Mensagens prontas de cobrança de cotação (WhatsApp), uma por tentativa. {nome} {cotacao} */
export function chaseMessage(attempt: number, o: { name?: string | null; quote?: string | null; seller?: string | null }): string {
  const hi = o.name ? `Olá, ${o.name.split(" ")[0]}!` : "Olá!";
  const q = o.quote ? `a cotação ${o.quote}` : "a cotação que enviei";
  const sign = o.seller ? `\n${o.seller.split(" ")[0]}` : "";
  if (attempt <= 0) return `${hi} Tudo bem? Passando para saber se você conseguiu avaliar ${q}. Posso ajustar algum item, prazo ou condição?${sign}`;
  if (attempt === 1) return `${hi} Voltando sobre ${q}. Ficou alguma dúvida ou algo que eu possa ajustar para você fechar? Se o momento mudou, é só me avisar.${sign}`;
  return `${hi} Última passada sobre ${q}: ainda faz sentido para vocês? Se preferir retomar mais adiante, combino o melhor momento e deixo a proposta de prontidão.${sign}`;
}

export const DEAL_EVENT_LABEL: Record<string, string> = {
  criado: "Negociação aberta",
  assumido: "Assumiu a negociação",
  repassado: "Trocou de vendedor",
  ligacao: "Ligação",
  whatsapp: "WhatsApp",
  email: "E-mail",
  cotacao: "Cotação enviada",
  nota: "Anotação",
  etapa: "Mudou de etapa",
  retorno: "Retorno agendado",
  ganho: "Faturado",
  perdido: "Negócio perdido",
  reaberto: "Reaberta",
};

export const fmtBRL = (cents: number | null | undefined) =>
  cents == null ? "—" : (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** "1.234,56" ou "1234.5" → centavos (ou null se inválido). */
export function parseMoneyToCents(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") return Number.isFinite(raw) && raw >= 0 ? Math.round(raw * 100) : null;
  let t = raw.replace(/[^\d.,]/g, "");
  if (!t) return null;
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if ((t.match(/\./g) ?? []).length > 1) t = t.replace(/\./g, "");
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? Math.round(n * 100) : null;
}
