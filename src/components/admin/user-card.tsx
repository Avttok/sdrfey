"use client";

import Link from "next/link";
import { Check, Clock, KeyRound, Pencil, RotateCcw, ShieldCheck, Sparkles, Target, Trash2, X } from "lucide-react";
import { useState } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { useRun } from "@/components/use-run";
import { btnGhost, btnPrimary, inputCls, panelCls } from "@/components/ui";
import { ACCENTS, resolveAccent, swatchBg } from "@/config/theme";
import { ROLE_META, ROLES, type Role } from "@/config/roles";
import { deleteUserAction, resetPasswordAction, triggerProfileScreenAction, updateUserAction } from "@/modules/admin/users";
import { resetUserSettingsAction } from "@/modules/admin/user-prefs";
import { RESET_KEYS, type ResetKey } from "@/modules/admin/user-prefs-spec";
import { NavPrefsForm } from "@/components/nav-prefs-form";

export type UserRow = { accent: string | null; id: number; username: string; name: string; roles: Role[]; active: boolean; dailyGoal: number | null; canManageGoals: boolean; inMetrics: boolean; permissions: Record<string, boolean>; hex: string; lastLoginAt: string | null; online: boolean; navLayout: "top" | "side"; navHrefs: string[] };

const ROLE_TONE: Record<Role, string> = { user: "#3b82f6", seller: "#22c55e", manager: "#eab308", admin: "#ef4444" };

/** Editor da pessoa: ao escolher alguém na lista, tudo já aparece aqui e é editável na hora (sem “Editar”). */
export function UserCard({ u, isMe }: { u: UserRow; isMe: boolean }) {
  const [f, setF] = useState(u);
  const [reset, setReset] = useState<Set<ResetKey>>(new Set());
  const { run, pending } = useRun();
  const { ask, dialog } = useConfirm(pending);
  const toggleRole = (r: Role) => setF({ ...f, roles: f.roles.includes(r) ? f.roles.filter((x) => x !== r) : [...f.roles, r] });
  const dirty = f.name !== u.name || f.roles.join() !== u.roles.join() || f.active !== u.active || f.inMetrics !== u.inMetrics || f.accent !== u.accent || f.dailyGoal !== u.dailyGoal || f.canManageGoals !== u.canManageGoals;
  const hex = resolveAccent(f.accent, f.roles).hex;
  const save = () => run(() => updateUserAction(u.id, { name: f.name, roles: f.roles, active: f.active, dailyGoal: f.dailyGoal, canManageGoals: f.canManageGoals, inMetrics: f.inMetrics, permissions: u.permissions, accent: f.accent }));
  const card = `${panelCls} p-4 sm:p-5`;
  const h = (I: typeof Check, t: string) => <h3 className="mb-3 flex items-center gap-2 text-sm font-bold"><span className="grid size-7 place-items-center rounded-lg bg-accent/15 text-accent"><I size={14} aria-hidden /></span>{t}</h3>;
  return (
    <div className="space-y-4">
      <section className={`${panelCls} relative overflow-hidden ${f.active ? "" : "opacity-80"}`}>
        <div aria-hidden className="h-2" style={{ background: `linear-gradient(90deg, ${hex}, color-mix(in srgb, ${hex} 35%, transparent))` }} />
        <div aria-hidden className="pointer-events-none absolute -right-10 top-4 size-44 rounded-full opacity-20 blur-3xl" style={{ background: hex }} />
        <div className="relative flex flex-wrap items-center gap-4 p-4 sm:p-5">
          <span className="relative grid size-16 shrink-0 place-items-center rounded-3xl text-xl font-extrabold text-white shadow-lg" style={{ background: `linear-gradient(135deg, ${hex}, color-mix(in srgb, ${hex} 60%, #000))` }}>
            {f.name.slice(0, 2).toUpperCase()}
            <span title={u.online ? "Online agora" : "Offline"} className={`absolute -bottom-1 -right-1 size-4 rounded-full border-[3px] border-panel ${u.online ? "bg-ok" : "bg-muted/50"}`} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="display truncate text-2xl leading-tight">{u.name}{isMe && <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 align-middle text-xs font-medium text-accent">você</span>}</p>
            <p className="truncate text-sm text-muted">@{u.username} · <span className="inline-flex items-center gap-1"><Clock size={12} aria-hidden /> último acesso: {u.lastLoginAt ?? "nunca"}</span></p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {f.roles.map((r) => <span key={r} className="rounded-full px-2.5 py-0.5 text-xs font-semibold" style={{ background: `color-mix(in srgb, ${ROLE_TONE[r]} 18%, transparent)`, color: `color-mix(in srgb, ${ROLE_TONE[r]} 75%, var(--ink))` }}>{ROLE_META[r].label}</span>)}
              {!f.active && <span className="rounded-full bg-danger/15 px-2.5 py-0.5 text-xs font-semibold text-danger">Bloqueado</span>}
              {!f.inMetrics && <span className="rounded-full bg-sunk px-2.5 py-0.5 text-xs font-medium text-muted">Fora das métricas</span>}
            </div>
          </div>
          <Link href="/admin/permissoes" className={btnGhost}><KeyRound size={15} aria-hidden /> Permissões</Link>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className={card}>
          {h(Pencil, "Cadastro")}
          <label className="block text-sm"><span className="mb-1 block text-muted">Nome</span><input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <fieldset className="mt-4">
            <legend className="mb-1.5 flex items-center gap-1.5 text-sm text-muted"><ShieldCheck size={14} aria-hidden /> Cargos (podem somar)</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ROLES.map((r) => { const on = f.roles.includes(r); return (
                <button key={r} type="button" aria-pressed={on} onClick={() => toggleRole(r)} className={`rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition ${on ? "" : "border-line text-muted hover:bg-sunk"}`} style={on ? { borderColor: ROLE_TONE[r], background: `color-mix(in srgb, ${ROLE_TONE[r]} 14%, transparent)` } : undefined}>{ROLE_META[r].label}</button>
              ); })}
            </div>
          </fieldset>
          <fieldset className="mt-4">
            <legend className="mb-1.5 text-sm text-muted">Cor da pessoa (aparece para todos)</legend>
            <div className="flex flex-wrap gap-2">
              {ACCENTS.map((a) => (
                <button key={a.key} type="button" title={a.label} aria-label={a.label} aria-pressed={f.accent === a.key} onClick={() => setF({ ...f, accent: a.key })} className="grid size-9 place-items-center rounded-full ring-offset-2 ring-offset-panel transition hover:scale-105 aria-pressed:ring-2 aria-pressed:ring-ink" style={{ background: swatchBg(a), color: "#fff" }}>{f.accent === a.key ? <Check size={16} aria-hidden /> : null}</button>
              ))}
              <button type="button" aria-pressed={!f.accent} onClick={() => setF({ ...f, accent: null })} className="rounded-full border border-line px-3 text-xs font-medium hover:bg-sunk aria-pressed:border-ink aria-pressed:bg-sunk">Padrão do cargo</button>
            </div>
          </fieldset>
        </section>

        <section className={card}>
          {h(Target, "Acesso e metas")}
          <div className="space-y-2.5">
            <Toggle on={f.active} disabled={isMe} onChange={(v) => setF({ ...f, active: v })} title="Acesso liberado" hint={isMe ? "Você não pode bloquear a si mesmo." : "Desligar bloqueia o login imediatamente."} />
            <Toggle on={f.inMetrics} onChange={(v) => setF({ ...f, inMetrics: v })} title="Aparece nas métricas" hint="Dashboard, Metas e ranking." />
            <Toggle on={f.canManageGoals} onChange={(v) => setF({ ...f, canManageGoals: v })} title="Pode definir metas da equipe" hint="Libera a tela de Metas para esta pessoa." />
          </div>
          <label className="mt-4 block text-sm"><span className="mb-1 block text-muted">Meta diária de atendimentos (vazio = padrão do sistema)</span><input className={`${inputCls} !w-40`} inputMode="numeric" value={f.dailyGoal ?? ""} placeholder="padrão" onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setF({ ...f, dailyGoal: v === "" ? null : Math.min(1000, Number(v)) }); }} /></label>
        </section>

        <section className={card}>
          {h(KeyRound, "Senha e primeiro acesso")}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnGhost} disabled={pending} onClick={() => ask({ title: "Redefinir a senha?", body: `A senha de ${u.name} volta para a inicial e a pessoa terá que criar uma nova no próximo acesso.`, label: "Sim, redefinir", icon: KeyRound, tone: "warn", onConfirm: () => run(() => resetPasswordAction(u.id)) })}><KeyRound size={15} aria-hidden /> Redefinir senha</button>
            <button type="button" className={btnGhost} disabled={pending} onClick={() => ask({ title: "Mostrar a tela de primeiro acesso?", body: `${u.name} passa de novo pela personalização do perfil no próximo acesso (a senha não muda).`, label: "Sim, mostrar", icon: Sparkles, tone: "warn", onConfirm: () => run(() => triggerProfileScreenAction(u.id)) })}><Sparkles size={15} aria-hidden /> Pedir personalização</button>
          </div>
        </section>

        <details className={`${card} xl:col-span-2`}>
          <summary className="flex cursor-pointer select-none items-center gap-2 text-sm font-bold"><span className="grid size-7 place-items-center rounded-lg bg-accent/15 text-accent"><RotateCcw size={14} aria-hidden /></span>Restaurar configurações ao padrão<span className="ml-auto text-xs font-normal text-muted">abrir</span></summary>
          <div className="mt-3">
          <ul className="mb-3 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                  {RESET_KEYS.map((r) => (
                    <li key={r.key}><label className="flex cursor-pointer items-start gap-2 rounded-lg bg-sunk px-3 py-2 text-sm"><input type="checkbox" className="mt-0.5 size-4" checked={reset.has(r.key)} onChange={(e) => { const n = new Set(reset); if (e.target.checked) n.add(r.key); else n.delete(r.key); setReset(n); }} /><span><span className="block font-medium">{r.label}</span><span className="block text-xs text-muted">{r.hint}</span></span></label></li>
                  ))}
                </ul>
          <div className="flex flex-wrap gap-2">
                  <button type="button" className={btnGhost} disabled={pending || reset.size === 0} onClick={() => ask({ title: "Restaurar o que você marcou?", body: `Os itens marcados de ${u.name} voltam ao padrão.`, label: "Sim, restaurar", icon: RotateCcw, tone: "warn", onConfirm: () => run(() => resetUserSettingsAction(u.id, [...reset]), undefined, () => { setReset(new Set()); undefined; }) })}><RotateCcw size={15} aria-hidden /> Restaurar marcados</button>
                  <button type="button" className={`${btnGhost} text-danger`} disabled={pending} onClick={() => ask({ title: `Restaurar TUDO de ${u.name}?`, body: "Cor, barra, mapa, fonte, metas próprias, permissões individuais, métricas, gestor e bloqueio voltam ao padrão. Nome, usuário, senha, cargos e acesso não mudam.", label: "Sim, restaurar tudo", icon: RotateCcw, tone: "warn", onConfirm: () => run(() => resetUserSettingsAction(u.id, ["all"]), undefined, () => undefined) })}><RotateCcw size={15} aria-hidden /> Restaurar tudo</button>
                </div>
          </div>
        </details>

        <section className={`${card} xl:col-span-2`}>
          {h(Clock, `Barra de navegação de ${u.name.split(" ")[0]}`)}
          <NavPrefsForm layoutOnly userId={u.id} layout={u.navLayout} hrefs={u.navHrefs} />
        </section>
      </div>

      {!isMe && (
        <section className={`${panelCls} flex flex-wrap items-center gap-3 border-danger/30 p-4`}>
          <p className="min-w-0 flex-1 text-sm"><b className="block">Zona de risco</b><span className="text-muted">Excluir remove a conta por completo; o histórico dela continua nos registros.</span></p>
          <button type="button" className={`${btnGhost} text-danger`} disabled={pending} onClick={() => ask({ title: "Excluir esta pessoa?", body: `${u.name} será excluída TOTALMENTE e não dá para desfazer. O histórico dela continua nos registros.`, label: "Sim, excluir", icon: Trash2, onConfirm: () => run(() => deleteUserAction(u.id)) })}><Trash2 size={15} aria-hidden /> Excluir pessoa</button>
        </section>
      )}

      {dirty && (
        <div className="sticky bottom-3 z-30 flex flex-wrap items-center gap-3 rounded-2xl border border-accent/40 bg-panel/95 p-3 shadow-xl backdrop-blur" role="status">
          <span className="flex-1 text-sm font-medium">Alterações não salvas em {u.name.split(" ")[0]}</span>
          <button type="button" className={btnGhost} disabled={pending} onClick={() => setF(u)}><X size={15} aria-hidden /> Descartar</button>
          <button type="button" className={btnPrimary} disabled={pending || f.name.trim().length < 2 || f.roles.length === 0} onClick={save}><Check size={15} aria-hidden /> Salvar alterações</button>
        </div>
      )}
      {dialog}
    </div>
  );
}

function Toggle({ on, onChange, title, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; title: string; hint: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className="flex w-full items-center gap-3 rounded-xl bg-sunk px-3.5 py-2.5 text-left disabled:opacity-60">
      <span className="flex-1"><span className="block text-sm font-medium">{title}</span><span className="block text-xs text-muted">{hint}</span></span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-ok" : "bg-line"}`}><span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${on ? "left-[1.375rem]" : "left-0.5"}`} /></span>
    </button>
  );
}
