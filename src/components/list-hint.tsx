"use client";

import { ListChecks, Play, Plus } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Modal } from "@/components/modal";
import { btnGhost, btnPrimary } from "@/components/ui";
import { describeFilters, type ListFilters } from "@/config/lists";
import { listIcon } from "@/components/list-visual";
import type { ListStats } from "@/modules/lists/queries";
import { startListByIdAction } from "@/modules/lists/actions";

type Item = { id: number; name: string; count: number; active: boolean; total?: number; stats?: ListStats; filters?: ListFilters };

/** Cartas no canto do Shuffler: sem lista, convida a criar uma; com listas, cada carta é uma lista (até 3). */
export function ListCards({ href, lists, kind }: { href: string; lists: Item[]; kind: "sdr" | "vendas" }) {
  const cards = lists.slice(0, 3);
  const [open, setOpen] = useState<Item | null>(null);
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  if (cards.length === 0) {
    return (
      <Link href={href} className="group sh-rise flex w-full max-w-md flex-col items-center gap-3 text-center" style={{ "--d": ".4s" } as React.CSSProperties}>
        <span className="relative block h-64 w-full">
          {[["-16deg", "-4.6rem", "0s"], ["14deg", "4.6rem", "-1.4s"]].map(([r, x, d]) => (
            <span key={r} aria-hidden className="sh-card absolute left-1/2 top-3 -ml-[4.5rem] h-48 w-[9rem] rounded-2xl border border-dashed border-accent/45 bg-panel/80 shadow-lg" style={{ "--r": r, "--x": x, "--s": 0.86, "--d": d } as React.CSSProperties} />
          ))}
          <span className="sh-card hint-pulse absolute left-1/2 top-1 -ml-[4.9rem] grid h-52 w-[9.8rem] place-items-center rounded-2xl border-2 border-accent bg-grad text-on-accent shadow-2xl shadow-accent/40 transition group-hover:-translate-y-1" style={{ "--d": "-.7s" } as React.CSSProperties}><Plus size={40} aria-hidden /></span>
        </span>
        <span className="text-sm"><b className="block text-base">Quer mais precisão na sua consulta?</b><span className="text-muted">Crie uma lista shuffler agora!</span></span>
      </Link>
    );
  }
  const spread = cards.length === 1 ? [0] : cards.length === 2 ? [-1, 1] : [-1, 0, 1];
  const go = (l: Item) => start(async () => { setErr(""); const r = await startListByIdAction(kind, l.id); if (r && !r.ok) setErr(r.message); });
  return (
    <div className="sh-rise flex w-full max-w-md flex-col items-center gap-3 text-center" style={{ "--d": ".4s" } as React.CSSProperties}>
      <span className="relative block h-64 w-full">
        {cards.map((l, i) => {
          const hex = l.filters?.color ?? "var(--accent)"; const Icon = listIcon(l.filters?.icon);
          return (
          <button key={l.id} type="button" onClick={() => { setErr(""); setOpen(l); }} aria-label={`Abrir a lista ${l.name}`} className="sh-card absolute left-1/2 top-3 -ml-[4.9rem] flex h-52 w-[9.8rem] cursor-pointer flex-col items-center justify-between overflow-hidden rounded-2xl border-2 p-4 shadow-xl transition hover:-translate-y-1" style={{ background: `linear-gradient(145deg, color-mix(in srgb, ${hex} ${l.active ? 30 : 18}%, var(--panel)), color-mix(in srgb, ${hex} 5%, var(--panel)) 75%)`, "--r": `${spread[i] * 13}deg`, "--x": `${spread[i] * 5.6}rem`, "--s": spread[i] === 0 ? 1 : 0.86, "--d": `${-i * 0.7}s`, zIndex: spread[i] === 0 ? 4 : l.active && cards.length < 3 ? 3 : 2, borderColor: `color-mix(in srgb, ${hex} ${l.active ? 90 : 50}%, transparent)` } as React.CSSProperties}>
            <Icon aria-hidden size={104} strokeWidth={1.4} className="pointer-events-none absolute -bottom-2 -right-2 -rotate-12 opacity-[.14]" style={{ color: hex }} />
            <span className="relative grid size-14 place-items-center rounded-2xl text-white" style={{ background: `linear-gradient(135deg, ${hex}, color-mix(in srgb, ${hex} 62%, #000))` }}><Icon size={28} aria-hidden /></span>
            <span className="relative line-clamp-2 w-full break-words text-base font-bold leading-tight">{l.name}</span>
            <span className="figure relative text-sm font-semibold text-muted">{l.count.toLocaleString("pt-BR")} leads</span>
          </button>
          );
        })}
      </span>
      <Link href={href} className="text-sm"><b className="block text-base">Suas listas</b><span className="text-muted underline-offset-2 hover:underline">Toque numa carta para começar · gerenciar listas</span></Link>
      {open && (
        <Modal onClose={() => !pending && setOpen(null)} icon={ListChecks} title={open.name} subtitle="Começar a sortear desta lista?" size="sm"
          footer={<><button type="button" className={btnPrimary} disabled={pending || open.count === 0} onClick={() => go(open)}><Play size={16} aria-hidden /> {pending ? "Abrindo…" : "Começar"}</button><button type="button" className={btnGhost} disabled={pending} onClick={() => setOpen(null)}>Agora não</button><Link href={href} className="ml-auto text-sm text-muted underline">Editar listas</Link></>}>
          <div className="grid grid-cols-2 gap-3 text-center">
            <p className="rounded-xl bg-sunk p-3"><b className="figure block text-2xl">{open.count.toLocaleString("pt-BR")}</b><span className="text-xs text-muted">leads para sortear</span></p>
            <p className="rounded-xl bg-sunk p-3"><b className="figure block text-2xl">{(open.stats?.original ?? open.total ?? open.count).toLocaleString("pt-BR")}</b><span className="text-xs text-muted">leads na lista original</span></p>
          </div>
          {open.stats && open.stats.original > 0 && (
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              {([["Já atendidos", open.stats.original - (open.total ?? open.count)], ["Qualificados", open.stats.qualified], ["Descartados", open.stats.discarded], ["Salvos", open.stats.saved], ["Trabalhados", open.stats.worked], ["Devolvidos à fila", open.stats.returned]] as const).filter(([, n]) => n > 0).map(([k, n]) => (
                <div key={k} className="flex items-baseline justify-between gap-2 border-b border-line/60 pb-1"><dt className="text-muted">{k}</dt><dd className="figure font-semibold">{n.toLocaleString("pt-BR")}</dd></div>
              ))}
              {open.total != null && open.total > open.count && <div className="col-span-2 flex items-baseline justify-between gap-2 text-xs text-muted"><dt>Na lista mas indisponíveis agora (em descanso/outro atendimento)</dt><dd className="figure font-semibold">{(open.total - open.count).toLocaleString("pt-BR")}</dd></div>}
            </dl>
          )}
          <p className="mt-3 text-sm text-muted">{(open.filters ? describeFilters(open.filters).join(" · ") : "") || "Sem filtros"}</p>
          {open.count === 0 && <p className="mt-3 text-sm font-medium text-warn">Esta lista não tem mais leads livres.</p>}
          {err && <p role="alert" className="mt-3 text-sm font-medium text-danger">{err}</p>}
        </Modal>
      )}
    </div>
  );
}
