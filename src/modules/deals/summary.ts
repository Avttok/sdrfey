import { parseLost } from "@/config/deals";
import type { DealRow } from "./queries";

type D = Pick<DealRow, "id" | "stage" | "sellerId" | "sellerName" | "mainCents" | "alerts" | "noNext" | "createdAt" | "closedAt" | "lostReason" | "stageSince">;

/** Chance de fechar (%) por etapa, como o Adm definiu em Parâmetros. */
export type StageProbs = Record<string, number>;
export const isOpen = (d: Pick<DealRow, "stage">) => d.stage !== "ganho" && d.stage !== "perdido";
/** Valor da negociação aberta × chance da etapa (centavos). */
export const weighted = (d: Pick<DealRow, "stage" | "mainCents">, probs: StageProbs) => Math.round((d.mainCents ?? 0) * ((probs[d.stage] ?? 0) / 100));
export const forecast = (list: Pick<DealRow, "stage" | "mainCents">[], probs: StageProbs) => list.filter(isOpen).reduce((a, d) => a + weighted(d, probs), 0);

const DAY = 86400_000;
export type SellerLine = { id: number | null; name: string; open: number; openCents: number; forecastCents: number; alerts: number; noNext: number; stale: number; won: number; wonCents: number; lost: number; winRate: number | null; cycleDays: number | null };

/** Resumo por vendedor: abertas, avisos, parados, previsão e, na janela de dias, ganhas, perdidas, taxa de ganho e ciclo médio. */
export function sellerSummary(rows: D[], probs: StageProbs, staleDays: number, windowDays = 90, now = Date.now()): SellerLine[] {
  const by = new Map<number | null, D[]>();
  for (const r of rows) by.set(r.sellerId, [...(by.get(r.sellerId) ?? []), r]);
  const since = now - windowDays * DAY;
  const out: SellerLine[] = [];
  for (const [id, list] of by) {
    if (id === null) continue;
    const open = list.filter(isOpen);
    const recent = (d: D) => !!d.closedAt && new Date(d.closedAt).getTime() >= since;
    const won = list.filter((d) => d.stage === "ganho" && recent(d)), lost = list.filter((d) => d.stage === "perdido" && recent(d));
    const cycles = won.map((d) => (new Date(d.closedAt!).getTime() - new Date(d.createdAt).getTime()) / DAY).filter((n) => n >= 0);
    out.push({
      id, name: list[0].sellerName ?? "?", open: open.length, openCents: open.reduce((a, d) => a + (d.mainCents ?? 0), 0), forecastCents: forecast(open, probs),
      alerts: open.filter((d) => d.alerts.length).length, noNext: open.filter((d) => d.noNext).length,
      stale: open.filter((d) => (now - new Date(d.stageSince).getTime()) / DAY >= staleDays * 2).length,
      won: won.length, wonCents: won.reduce((a, d) => a + (d.mainCents ?? 0), 0), lost: lost.length,
      winRate: won.length + lost.length ? won.length / (won.length + lost.length) : null,
      cycleDays: cycles.length ? cycles.reduce((a, n) => a + n, 0) / cycles.length : null,
    });
  }
  return out.sort((a, b) => b.openCents - a.openCents);
}

export type LostLine = { label: string; kind: "interno" | "externo" | "outro"; n: number; cents: number; bySeller: { name: string; n: number }[] };
/** Perdidas na janela, agrupadas por motivo (lista fixa). */
export function lostReport(rows: D[], windowDays = 90, now = Date.now()): { total: number; cents: number; lines: LostLine[] } {
  const since = now - windowDays * DAY;
  const lost = rows.filter((d) => d.stage === "perdido" && d.closedAt && new Date(d.closedAt).getTime() >= since);
  const m = new Map<string, LostLine & { s: Map<string, number> }>();
  for (const d of lost) {
    const p = parseLost(d.lostReason);
    const cur = m.get(p.label) ?? { label: p.label, kind: p.kind, n: 0, cents: 0, bySeller: [], s: new Map<string, number>() };
    cur.n++; cur.cents += d.mainCents ?? 0;
    const who = d.sellerName ?? "Sem vendedor";
    cur.s.set(who, (cur.s.get(who) ?? 0) + 1);
    m.set(p.label, cur);
  }
  const lines = [...m.values()].map(({ s, ...l }) => ({ ...l, bySeller: [...s].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n) })).sort((a, b) => b.n - a.n);
  return { total: lost.length, cents: lost.reduce((a, d) => a + (d.mainCents ?? 0), 0), lines };
}
