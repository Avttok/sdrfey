import { sql } from "drizzle-orm";
import { ArrowUpRight, Briefcase, CheckCircle2, ClipboardCheck, Database, DatabaseZap, Download, FileClock, FlaskConical, Radio, ShieldAlert, TriangleAlert, Upload, UserPlus, Users, Activity, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ADMIN_SECTIONS } from "@/config/admin-sections";
import { db } from "@/db";
import { glass, Mark, Tile } from "@/components/theme-kit";
import { fmtDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Central do Adm" };
export const dynamic = "force-dynamic";

/** Central do Adm: números do sistema, atalhos para cada área e as últimas alterações. */
export default async function AdminHome() {
  const [[c], recent] = await Promise.all([
    db.execute<{ users: number; online: number; leads: number; consulted: number; deals: number; tests: number; never: number; mustchange: number; blocked: number; admins: number; noeox: number; late: number }>(sql`
      select (select count(*)::int from users where active) users,
             (select count(*)::int from presence where last_seen_at > now() - interval '90 seconds') online,
             (select count(*)::int from leads where not is_test) leads,
             (select count(*)::int from leads where not is_test and enriched_at is not null) consulted,
             (select count(*)::int from deals where not is_test and stage not in ('ganho','perdido')) deals,
             (select count(*)::int from leads where is_test) tests,
             (select count(*)::int from users where active and last_login_at is null) never,
             (select count(*)::int from users where active and must_change_password and last_login_at is not null) mustchange,
             (select count(*)::int from users where not active) blocked,
             (select count(*)::int from users where active and 'admin' = any(roles)) admins,
             (select count(*)::int from leads where not is_test and coalesce(eox_id,'') = '') noeox,
             (select count(*)::int from tasks where done_at is null and due_at is not null and due_at < now()) late`),
    db.execute<{ at: Date; who: string | null; action: string; field: string | null; new_value: string | null }>(sql`select a.at, u.name as who, a.action, a.field, a.new_value from audit_log a left join users u on u.id = a.user_id where a.entity in ('user','setting','tag','import') order by a.id desc limit 8`),
  ]);
  const pct = c.leads ? Math.round((c.consulted / c.leads) * 100) : 0;
  const tiles = [
    { I: Users, t: "Contas ativas", hex: "#8b5cf6", v: c.users, s: `${c.online} online agora`, href: "/admin/usuarios" },
    { I: Database, t: "Leads", hex: "#6366f1", v: c.leads, s: `${c.tests} de teste`, href: "/admin/banco" },
    { I: DatabaseZap, t: "CNPJ consultados", hex: "#14b8a6", v: `${pct}%`, s: `${c.consulted.toLocaleString("pt-BR")} de ${c.leads.toLocaleString("pt-BR")}`, href: "/admin/consulta-cnpj" },
    { I: Briefcase, t: "Negociações abertas", hex: "#f97316", v: c.deals, s: "em andamento", href: "/admin/vendas" },
    { I: ClipboardCheck, t: "Tarefas atrasadas", hex: c.late ? "#ef4444" : "#10b981", v: c.late, s: c.late ? "da equipe toda" : "nenhuma atrasada", href: "/tarefas" },
    { I: Activity, t: "Online agora", hex: "#0ea5e9", v: c.online, s: `de ${c.users} contas ativas`, href: "/admin/ao-vivo" },
  ];
  type Alert = { level: "warn" | "info"; text: string; href: string; cta: string };
  const alerts: Alert[] = [
    c.admins <= 1 ? { level: "warn" as const, text: "Só existe 1 Adm ativo. Se essa conta travar, ninguém entra aqui.", href: "/admin/usuarios", cta: "Criar outro Adm" } : null,
    c.never > 0 ? { level: "warn" as const, text: `${c.never} ${c.never === 1 ? "conta ativa nunca entrou" : "contas ativas nunca entraram"} no sistema.`, href: "/admin/usuarios", cta: "Ver equipe" } : null,
    c.mustchange > 0 ? { level: "info" as const, text: `${c.mustchange} ${c.mustchange === 1 ? "pessoa ainda está" : "pessoas ainda estão"} com a senha inicial (troca pendente).`, href: "/admin/usuarios", cta: "Ver equipe" } : null,
    c.late > 0 ? { level: "warn" as const, text: `${c.late} ${c.late === 1 ? "tarefa atrasada" : "tarefas atrasadas"} na equipe.`, href: "/tarefas", cta: "Abrir tarefas" } : null,
    c.leads - c.consulted > 0 ? { level: "info" as const, text: `${(c.leads - c.consulted).toLocaleString("pt-BR")} leads ainda sem consulta de CNPJ.`, href: "/admin/consulta-cnpj", cta: "Consultar" } : null,
    c.noeox > 0 ? { level: "info" as const, text: `${c.noeox.toLocaleString("pt-BR")} leads sem o cadastro da EOX ligado.`, href: "/admin/eox?aba=consulta", cta: "Consultar EOX" } : null,
    c.tests > 0 ? { level: "info" as const, text: `${c.tests} ${c.tests === 1 ? "lead de teste existe" : "leads de teste existem"} (não entram nos números).`, href: "/admin/modo-teste", cta: "Modo teste" } : null,
  ].filter((x): x is Alert => !!x);
  const quick: { href: string; label: string; I: LucideIcon; hex: string }[] = [
    { href: "/admin/usuarios", label: "Nova pessoa", I: UserPlus, hex: "#8b5cf6" },
    { href: "/admin/importar", label: "Importar planilha", I: Upload, hex: "#f59e0b" },
    { href: "/admin/exportar", label: "Exportar / backup", I: Download, hex: "#10b981" },
    { href: "/admin/ao-vivo", label: "Ao vivo", I: Radio, hex: "#ef4444" },
    { href: "/admin/modo-teste", label: "Modo teste", I: FlaskConical, hex: "#ec4899" },
  ];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2" aria-label="Atalhos">
        {quick.map(({ href, label, I, hex }) => <Link key={href} href={href} className="lift inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3.5 py-2 text-sm font-semibold shadow-sm hover:border-accent/50"><span className="grid size-6 place-items-center rounded-full text-white" style={{ background: hex }}><I size={13} aria-hidden /></span>{label}</Link>)}
      </div>

      <section className="overflow-hidden rounded-3xl border-[1.5px]" style={glass(alerts.some((a) => a.level === "warn") ? "#f59e0b" : "#10b981", 12, 3)}>
        <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-semibold">{alerts.length ? <ShieldAlert size={16} className="text-warn" aria-hidden /> : <CheckCircle2 size={16} className="text-ok" aria-hidden />} {alerts.length ? `Atenção (${alerts.length})` : "Tudo certo por aqui"}</h2>
        {alerts.length > 0 ? <ul className="divide-y divide-line/70">{alerts.map((a) => <li key={a.text} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm"><TriangleAlert size={15} aria-hidden className={a.level === "warn" ? "text-warn" : "text-muted"} /><span className="min-w-0 flex-1">{a.text}</span><Link href={a.href} className="rounded-full px-3 py-1 text-xs font-semibold text-accent hover:bg-accent/10">{a.cta} →</Link></li>)}</ul> : <p className="p-4 text-sm text-muted">Nenhuma pendência de contas, tarefas ou consultas.</p>}
      </section>

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        {tiles.map(({ I, t, v, s, href, hex }, i) => (
          <Link key={t} href={href} style={{ ...glass(hex, 18, 4), "--i": i } as React.CSSProperties} className="card-in group relative block overflow-hidden rounded-3xl border-[1.5px] p-4 shadow-[0_10px_30px_-18px_rgb(0_0_0/0.35)] transition hover:-translate-y-0.5 hover:shadow-xl">
            <Mark icon={I} hex={hex} size={92} />
            <div className="relative flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold uppercase tracking-wide text-muted">{t}</p>
                <p className="figure mt-2 text-3xl font-extrabold leading-none">{typeof v === "number" ? v.toLocaleString("pt-BR") : v}</p>
                <p className="mt-2 flex items-center gap-1 truncate text-xs text-muted">{s}<ArrowUpRight size={13} className="opacity-0 transition group-hover:opacity-100" aria-hidden /></p>
              </div>
              <Tile icon={I} hex={hex} />
            </div>
          </Link>
        ))}
      </div>

      {ADMIN_SECTIONS.map((s) => (
        <section key={s.id} className="space-y-2.5">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><span aria-hidden className="h-4 w-1 rounded-full" style={{ background: s.hue }} />{s.title}</h2>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {s.items.map(({ href, label, hint, icon: Icon }, i) => (
              <Link key={href} href={href} className="lift card-in group relative flex items-center gap-3.5 overflow-hidden rounded-2xl border-[1.5px] p-4" style={{ ...glass(s.hue, 12, 3), "--i": i } as React.CSSProperties}>
                <Mark icon={Icon} hex={s.hue} size={84} />
                <span className="relative"><Tile icon={Icon} hex={s.hue} /></span>
                <span className="min-w-0"><span className="block font-semibold leading-tight">{label}</span><span className="line-clamp-2 break-words text-xs text-muted">{hint}</span></span>
                <ArrowUpRight size={16} className="ml-auto shrink-0 text-muted opacity-0 transition group-hover:opacity-100" aria-hidden />
              </Link>
            ))}
          </div>
        </section>
      ))}

      <section className="overflow-hidden rounded-3xl border-[1.5px]" style={glass("#64748b", 10, 2)}>
        <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-semibold"><FileClock size={16} className="text-accent" aria-hidden /> Últimas alterações do sistema <Link href="/registro" className="ml-auto text-xs font-medium text-accent hover:underline">ver registro completo</Link></h2>
        <ul className="divide-y divide-line/70">
          {recent.map((r, i) => <li key={i} className="flex items-baseline gap-3 px-4 py-2.5 text-sm"><Radio size={12} className="mt-1 shrink-0 text-accent" aria-hidden /><span className="min-w-0 flex-1 truncate"><b className="font-semibold">{r.who ?? "Sistema"}</b> {r.action}{r.field ? ` · ${r.field}` : ""}{r.new_value ? <span className="text-muted"> → {r.new_value.slice(0, 60)}</span> : null}</span><span className="figure shrink-0 text-xs text-muted">{fmtDateTime(r.at)}</span></li>)}
          {!recent.length && <li className="p-6 text-center text-sm text-muted">Nenhuma alteração registrada ainda.</li>}
        </ul>
      </section>
    </div>
  );
}
