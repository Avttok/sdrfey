import { ArrowRight, ExternalLink, Gauge, ScrollText, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { AuditFilters } from "@/components/audit-filters";
import { Pagination } from "@/components/pagination";
import { PageHead } from "@/components/page-head";
import { PersonBubble } from "@/components/person-bubble";
import { glass } from "@/components/theme-kit";
import { btnGhost, panelCls } from "@/components/ui";
import { bubbleHex } from "@/config/theme";
import { db, users } from "@/db";
import { fmtDateTimeSec, plural, TZ } from "@/lib/format";
import { describeMeta } from "@/lib/audit-meta";
import { ENTITY_LABEL, listAudit, parseAuditFilters } from "@/modules/audit/query";
import { requireUser } from "@/modules/auth/guard";
import { visibleUsers } from "@/modules/auth/visibility";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Toda a atividade" };
export const dynamic = "force-dynamic";

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
const hourFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit" });
const HEX: Record<string, string> = { lead: "#6366f1", visit: "#0ea5e9", deal: "#f59e0b", session: "#0ea5e9", tag: "#10b981", goal: "#f59e0b", task: "#8b5cf6", user: "#64748b" };

/**
 * Tudo o que a pessoa fez no sistema (atendimentos, tarefas, negociações, shufflers, contatos, tags, metas…), não só o que passou pelo shuffler.
 * O Adm vê a atividade de todos e filtra por pessoa.
 */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireUser();
  if (!me.isAdmin && !me.permissions["tab.historico"] && !me.permissions["tab.historico_vendas"]) redirect("/conta");
  const sp = await searchParams;
  const admin = me.roles.includes("admin");
  const f = parseAuditFilters(sp);
  // só o Adm (visão "tudo") vê a atividade dos outros; os demais veem a própria
  const filters = { ...f, user: admin ? f.user : String(me.id), viewer: { id: me.id, roles: me.roles } };
  const [people, { total, rows, pages }] = await Promise.all([
    admin ? db.select({ id: users.id, name: users.name }).from(users).where(and(eq(users.active, true), visibleUsers(me))).orderBy(asc(users.name)) : Promise.resolve([{ id: me.id, name: me.name }]),
    listAudit(filters),
  ]);
  const types: [string, string][] = Object.entries(ENTITY_LABEL).filter(([k]) => k !== "visit").map(([k, v]) => [k, v] as [string, string]);
  const href = (n: number) => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && k !== "page") p.set(k, v); p.set("page", String(n)); return `/atividade?${p}`; };
  const today = dayFmt.format(new Date()), yest = dayFmt.format(new Date(Date.now() - 864e5));
  const label = (k: string) => (k === today ? "Hoje" : k === yest ? "Ontem" : fmtDateTimeSec(`${k}T12:00:00-03:00`).slice(0, 10));
  const byDay = new Map<string, typeof rows>();
  for (const r of rows) { const k = dayFmt.format(r.at); byDay.set(k, [...(byDay.get(k) ?? []), r]); }

  return (
    <div className="space-y-5">
      <PageHead icon={ScrollText} title="Toda a atividade" subtitle={admin ? "Tudo o que cada pessoa fez no sistema" : "Tudo o que você fez no sistema, em ordem"} hex="#8b5cf6" stats={[
        { icon: Gauge, label: "Registros", value: total, hex: "#8b5cf6" },
        { icon: Users, label: admin ? "Pessoas no filtro" : "Pessoa", value: admin ? (f.user ? 1 : people.length) : 1, hex: "#0ea5e9" },
      ]}>
        <Link prefetch={false} className={btnGhost} href="/historico">Atendidos</Link>
      </PageHead>
      <Suspense fallback={null}><AuditFilters people={people} types={types} /></Suspense>
      {[...byDay.entries()].map(([day, list]) => (
        <section key={day} className="space-y-2">
          <h2 className="display flex items-baseline gap-2 text-lg">{label(day)} <span className="figure text-xs font-normal text-muted">{plural(list.length, "registro", "registros")}</span></h2>
          <ul className="space-y-1.5">
            {list.map((r) => (
              <li key={r.id} className="rounded-2xl border-[1.5px] p-3 text-sm" style={glass(HEX[r.entity] ?? "#64748b", 8, 2)}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {admin && r.userName && <PersonBubble userId={r.userId} name={r.userName} hex={bubbleHex(r.userAccent, r.userId ?? 0, r.userRoles ?? undefined)} />}
                  <b>{r.action}</b>{r.field ? <span className="text-muted">· {r.field}</span> : null}
                  {r.company && <span className="text-muted">· {r.company}</span>}
                  <span className="rounded-full bg-sunk px-2 py-0.5 text-[11px] text-muted">{ENTITY_LABEL[r.entity] ?? r.entity}</span>
                  <time className="figure ml-auto text-xs text-muted">{hourFmt.format(r.at)}</time>
                  {r.leadId && <Link className="text-accent" href={`/leads/${r.leadId}`} aria-label="Abrir lead"><ExternalLink size={14} aria-hidden /></Link>}
                </div>
                {(r.oldValue != null || r.newValue != null) && (
                  <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="max-w-full break-words rounded-md bg-danger/10 px-2 py-0.5 text-danger line-through">{r.oldValue ?? "vazio"}</span>
                    <ArrowRight size={13} className="text-muted" aria-hidden />
                    <span className="max-w-full break-words rounded-md bg-ok/10 px-2 py-0.5 text-ok">{r.newValue ?? "vazio"}</span>
                  </p>
                )}
                {describeMeta(r.meta).length > 0 && <p className="mt-1.5 flex flex-wrap gap-1.5 text-xs">{describeMeta(r.meta).map((m) => <span key={m.label} className="rounded-md bg-sunk px-2 py-0.5 text-muted"><span className="font-medium text-ink">{m.label}:</span> {m.value}</span>)}</p>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {rows.length === 0 && <div className={`${panelCls} p-10 text-center text-muted`}>Nenhuma atividade com esses filtros.</div>}
      <Pagination page={f.page} pages={pages} href={href} />
    </div>
  );
}
