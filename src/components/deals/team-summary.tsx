import { BarChart3, TrendingDown } from "lucide-react";
import { fmtBRL } from "@/config/deals";
import type { LostLine, SellerLine } from "@/modules/deals/summary";

const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
const KIND = { interno: "Do nosso lado", externo: "Fora do nosso controle", outro: "Outro" } as const;
const KIND_COLOR = { interno: "var(--warn)", externo: "var(--accent)", outro: "var(--muted)" } as const;

/** Resumo do gestor: uma linha por vendedor (cartões no celular, tabela no computador). */
export function TeamSummary({ lines, windowDays }: { lines: SellerLine[]; windowDays: number }) {
  if (!lines.length) return null;
  return (
    <section aria-label="Resumo por vendedor" className="card-surface card-edge relative overflow-hidden rounded-3xl p-5">
      <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-grad opacity-80" />
      <h2 className="mb-1 flex items-center gap-2 text-[15px] font-bold"><BarChart3 size={16} className="text-accent" aria-hidden /> Resumo por vendedor</h2>
      <p className="mb-3 text-xs text-muted">Abertas agora; ganhas e perdidas dos últimos {windowDays} dias. “Parados” = mais que o dobro do prazo na mesma etapa.</p>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[44rem] text-sm">
          <thead><tr className="text-left text-xs text-muted"><th className="py-1.5 pr-3 font-semibold">Vendedor</th><th className="px-2 font-semibold">Abertas</th><th className="px-2 font-semibold">Previsto</th><th className="px-2 font-semibold">Com aviso</th><th className="px-2 font-semibold">Sem próx. ação</th><th className="px-2 font-semibold">Parados</th><th className="px-2 font-semibold">Ganhas</th><th className="px-2 font-semibold">Perdidas</th><th className="px-2 font-semibold">Taxa</th><th className="px-2 font-semibold">Ciclo</th></tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id} className="border-t border-line/60">
                <td className="py-2 pr-3 font-semibold">{l.name}</td>
                <td className="figure px-2">{l.open}<span className="ml-1 text-xs text-muted">{fmtBRL(l.openCents)}</span></td>
                <td className="figure px-2">{fmtBRL(l.forecastCents)}</td>
                <td className={`figure px-2 ${l.alerts ? "font-bold text-danger" : "text-muted"}`}>{l.alerts}</td>
                <td className={`figure px-2 ${l.noNext ? "font-bold text-warn" : "text-muted"}`}>{l.noNext}</td>
                <td className={`figure px-2 ${l.stale ? "font-bold text-warn" : "text-muted"}`}>{l.stale}</td>
                <td className="figure px-2">{l.won}<span className="ml-1 text-xs text-muted">{fmtBRL(l.wonCents)}</span></td>
                <td className="figure px-2">{l.lost}</td>
                <td className="figure px-2 font-semibold">{pct(l.winRate)}</td>
                <td className="figure px-2 text-muted">{l.cycleDays === null ? "—" : `${Math.round(l.cycleDays)} d`}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="grid gap-2 md:hidden">
        {lines.map((l) => (
          <li key={l.id} className="rounded-2xl border border-line/70 p-3 text-sm">
            <p className="font-bold">{l.name}</p>
            <p className="figure mt-1 text-xs text-muted">{l.open} abertas · {fmtBRL(l.openCents)} · previsto {fmtBRL(l.forecastCents)}</p>
            <p className="figure mt-1 text-xs"><span className={l.alerts ? "font-bold text-danger" : "text-muted"}>{l.alerts} com aviso</span> · <span className={l.noNext ? "font-bold text-warn" : "text-muted"}>{l.noNext} sem próx. ação</span> · <span className={l.stale ? "font-bold text-warn" : "text-muted"}>{l.stale} parados</span></p>
            <p className="figure mt-1 text-xs text-muted">{l.won} ganhas · {l.lost} perdidas · taxa {pct(l.winRate)}{l.cycleDays === null ? "" : ` · ciclo ${Math.round(l.cycleDays)} d`}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Perdas por motivo (lista fixa). Cada barra é a parte do total de perdas. */
export function LostReport({ total, cents, lines, windowDays }: { total: number; cents: number; lines: LostLine[]; windowDays: number }) {
  return (
    <section aria-label="Negociações perdidas por motivo" className="card-surface card-edge relative overflow-hidden rounded-3xl p-5">
      <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-grad opacity-80" />
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[15px] font-bold"><TrendingDown size={16} className="text-danger" aria-hidden /> Perdidas por motivo</h2>
        <p className="figure text-xs text-muted">{total} nos últimos {windowDays} dias{cents ? ` · ${fmtBRL(cents)}` : ""}</p>
      </div>
      {total === 0 ? <p className="text-sm text-muted">Nenhuma negociação perdida neste período.</p> : (
        <ul className="space-y-2.5">
          {lines.map((l) => (
            <li key={l.label}>
              <div className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate font-semibold" title={l.label}>{l.label}</span><span className="figure shrink-0 text-xs text-muted">{l.n} · {Math.round((l.n / total) * 100)}%{l.cents ? ` · ${fmtBRL(l.cents)}` : ""}</span></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-sunk"><span className="block h-full rounded-full" style={{ width: `${(l.n / total) * 100}%`, background: KIND_COLOR[l.kind] }} /></div>
              <p className="mt-0.5 text-[11px] text-muted">{KIND[l.kind]}{l.bySeller.length ? ` · ${l.bySeller.map((s) => `${s.name.split(" ")[0]} ${s.n}`).join(", ")}` : ""}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
