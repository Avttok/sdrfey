"use client";

import { Users } from "lucide-react";
import { useRouter } from "next/navigation";

type P = { id: number; name: string; hex: string };

/** Escolha de quem editar: clicar na pessoa já abre o editor dela (sem botão “Editar”). “Todos” volta ao padrão da equipe. */
export function NavPersonPicker({ people, current }: { people: P[]; current: number }) {
  const router = useRouter();
  const chip = (on: boolean) => `inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold transition ${on ? "border-transparent bg-grad text-on-accent shadow" : "border-line bg-panel text-muted hover:border-accent/50 hover:text-ink"}`;
  return (
    <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Para quem é a barra">
      <button type="button" role="tab" aria-selected={!current} className={chip(!current)} onClick={() => router.push("/admin/barra")}><Users size={14} aria-hidden /> Todos</button>
      {people.map((p) => (
        <button key={p.id} type="button" role="tab" aria-selected={current === p.id} className={chip(current === p.id)} onClick={() => router.push(`/admin/barra?u=${p.id}`)}>
          <span className="grid size-5 place-items-center rounded-full text-[9px] font-bold text-white" style={{ background: p.hex }}>{p.name.slice(0, 2).toUpperCase()}</span>{p.name.split(" ")[0]}
        </button>
      ))}
    </div>
  );
}
