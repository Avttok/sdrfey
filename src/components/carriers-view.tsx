"use client";

import { Select } from "@/components/select";
import { Calculator, Clock, FileUp, MapPin, Pencil, Plus, Search, Trash2, Truck, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { estimateFreight, FREIGHT_MODES, REGIONS, type CarrierRow, type FreightMode, type Region } from "@/config/carriers";
import { UFS } from "@/config/lists";
import { useConfirm } from "@/components/confirm-dialog";
import { FilterBar } from "@/components/filter-bar";
import { FilterGroup, Pill } from "@/components/filter-ui";
import { Block, Modal } from "@/components/modal";
import { Panel } from "@/components/theme-kit";
import { btnGhost, btnPrimary, inputCls, panelCls } from "@/components/ui";
import { useRun } from "@/components/use-run";
import { deleteCarrierAction, saveCarrierAction } from "@/modules/carriers/actions";
import { parseMoneyToCents, fmtBRL } from "@/config/deals";

const HEX = "#f59e0b";
const MODE_STYLE: Record<FreightMode, string> = { CIF: "bg-ok/15 text-ok", FOB: "bg-accent/15 text-accent", RED: "bg-warn/20 text-ink" };
const MODE_HEX: Record<FreightMode, string> = { CIF: "#10b981", FOB: "#6366f1", RED: "#f59e0b" };
const pct = (n: number | null) => (n == null ? "—" : `${String(n).replace(".", ",")}%`);
const days = (n: number | null) => (n == null ? "—" : `${n} d.u.`);
const SORTS = { uf: "Estado A–Z", nome: "Nome A–Z", capital: "Menor frete na capital", interior: "Menor frete no interior", prazo: "Menor prazo na capital" } as const;
type SortKey = keyof typeof SORTS;

type Draft = { id?: number; ufs?: string[]; aroundPct: string; aroundDays: string; uf: string; mode: FreightMode; name: string; capitalPct: string; interiorPct: string; capitalDays: string; interiorDays: string; min: string; contact: string; note: string; active: boolean };
const num = (s: string) => { const t = s.replace("%", "").replace(",", ".").trim(); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : NaN; };
const blank = (uf = "SP"): Draft => ({ ufs: [uf], aroundPct: "", aroundDays: "", uf, mode: "CIF", name: "", capitalPct: "", interiorPct: "", capitalDays: "", interiorDays: "", min: "", contact: "", note: "", active: true });
const toDraft = (c: CarrierRow): Draft => ({ id: c.id, aroundPct: c.aroundPct == null ? "" : String(c.aroundPct).replace(".", ","), aroundDays: c.aroundDays == null ? "" : String(c.aroundDays), uf: c.uf, mode: c.mode, name: c.name, capitalPct: c.capitalPct == null ? "" : String(c.capitalPct).replace(".", ","), interiorPct: c.interiorPct == null ? "" : String(c.interiorPct).replace(".", ","), capitalDays: c.capitalDays == null ? "" : String(c.capitalDays), interiorDays: c.interiorDays == null ? "" : String(c.interiorDays), min: c.minCents == null ? "" : (c.minCents / 100).toFixed(2).replace(".", ","), contact: c.contact ?? "", note: c.note ?? "", active: c.active });

function Editor({ d, setD, onClose, onDelete }: { d: Draft; setD: (d: Draft) => void; onClose: () => void; onDelete?: () => void }) {
  const { run, pending } = useRun();
  const red = d.mode === "RED";
  const save = () => run(() => saveCarrierAction({ id: d.id, uf: d.uf, mode: d.mode, name: d.name, ufs: d.id ? undefined : d.ufs, aroundPct: red ? null : num(d.aroundPct), aroundDays: red ? null : num(d.aroundDays), capitalPct: red ? null : num(d.capitalPct), interiorPct: red ? null : num(d.interiorPct), capitalDays: red ? null : num(d.capitalDays), interiorDays: red ? null : num(d.interiorDays), minCents: !red && d.min.trim() ? parseMoneyToCents(d.min) : null, contact: d.contact.trim() || null, note: d.note.trim() || null, active: d.active }), undefined, onClose);
  const f = (k: keyof Draft, label: string, ph?: string) => <label className="block text-sm"><span className="mb-1 block text-muted">{label}</span><input className={inputCls} value={String(d[k] ?? "")} placeholder={ph} inputMode={["name", "contact", "note"].includes(k) ? "text" : "decimal"} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>;
  return (
    <Modal onClose={onClose} locked={pending} size="lg" icon={Truck} title={d.id ? "Editar transportadora" : "Nova transportadora"} subtitle={d.id ? `${d.uf} · ${d.mode}` : "Cadastre uma vez e marque todos os estados que ela atende"}
      footer={<>{onDelete && <button type="button" className={`${btnGhost} text-danger`} disabled={pending} onClick={onDelete}><Trash2 size={15} aria-hidden /> Excluir</button>}<span className="flex-1" /><button type="button" className={btnGhost} onClick={onClose}>Cancelar</button><button type="button" className={btnPrimary} disabled={pending || !d.name.trim()} onClick={save}>Salvar</button></>}>
      <div className="space-y-5">
        <Block title="Quem e onde" icon={MapPin}>
          <div className="grid gap-3 sm:grid-cols-3">
            {f("name", "Transportadora")}
            <label className="block text-sm"><span className="mb-1 block text-muted">Tipo de frete</span><Select className={inputCls} value={d.mode} onChange={(e) => setD({ ...d, mode: e.target.value as FreightMode })}>{Object.entries(FREIGHT_MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></label>
            {d.id ? <label className="block text-sm"><span className="mb-1 block text-muted">Estado</span><Select className={inputCls} value={d.uf} onChange={(e) => setD({ ...d, uf: e.target.value })}>{UFS.map((u) => <option key={u}>{u}</option>)}</Select></label> : null}
          </div>
          {!d.id && (
            <div className="mt-3 text-sm">
              <span className="mb-1.5 block text-muted">Estados que atende · marque quantos quiser <button type="button" className="ml-2 text-xs text-accent hover:underline" onClick={() => setD({ ...d, ufs: [...UFS] })}>todos</button><button type="button" className="ml-2 text-xs text-accent hover:underline" onClick={() => setD({ ...d, ufs: [] })}>nenhum</button></span>
              <div className="flex flex-wrap gap-1.5">{UFS.map((u) => { const on = d.ufs?.includes(u); return <button key={u} type="button" aria-pressed={!!on} onClick={() => { const next = on ? (d.ufs ?? []).filter((x) => x !== u) : [...(d.ufs ?? []), u]; setD({ ...d, ufs: next, uf: next[0] ?? d.uf }); }} className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${on ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:border-accent/50"}`}>{u}</button>; })}</div>
            </div>
          )}
        </Block>
        {red && <p className="flex items-start gap-2 rounded-2xl border border-warn/40 bg-warn/10 p-3 text-sm"><Truck size={16} className="mt-0.5 shrink-0 text-warn" aria-hidden /><span><b>Redespacho.</b> Leva o pedido só até São Paulo, por uma linha comum da Fey. De SP até a entrega, o cliente cuida do frete com a transportadora dele. Normalmente sem cobrança. Por isso não há % de frete nem prazo para preencher.</span></p>}
        {!red && <Block title="Frete e prazo por região" icon={Clock}>
          <div className="grid gap-3 sm:grid-cols-3">
            {(["capital", "around", "interior"] as const).map((r) => (
              <div key={r} className="space-y-2 rounded-2xl border border-line bg-sunk/40 p-3">
                <p className="text-sm font-semibold">{r === "capital" ? REGIONS.capital : r === "around" ? REGIONS.redondezas : REGIONS.interior}</p>
                {f(`${r}Pct` as keyof Draft, "% do frete", "3,5")}
                {f(`${r}Days` as keyof Draft, "Dias úteis", "2")}
              </div>
            ))}
          </div>
        </Block>}
        <Block title="Condições" icon={Truck}>
          <div className="grid gap-3 sm:grid-cols-2">{!red && f("min", "Frete mínimo (R$)", "80,00")}{f("contact", "Contato")}</div>
          <label className="mt-3 block text-sm"><span className="mb-1 block text-muted">Observação</span><input className={inputCls} value={d.note} maxLength={400} onChange={(e) => setD({ ...d, note: e.target.value })} /></label>
          <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} /> Ativa (aparece na calculadora de frete)</label>
        </Block>
      </div>
    </Modal>
  );
}

/** Botão do cabeçalho da página: abre a janela de nova transportadora. */
export function NewCarrierButton() {
  return <button type="button" className={`${btnPrimary} shadow-md`} onClick={() => window.dispatchEvent(new Event("carrier:new"))}><Plus size={17} aria-hidden /> Nova transportadora</button>;
}

export function CarriersView({ rows, canEdit }: { rows: CarrierRow[]; canEdit: boolean }) {
  const [uf, setUf] = useState("");
  const [mode, setMode] = useState<FreightMode | "">("");
  const [status, setStatus] = useState<"" | "ativa" | "inativa">("");
  const [sort, setSort] = useState<SortKey>("uf");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Draft | null>(null);
  const [calcValue, setCalcValue] = useState("");
  const [region, setRegion] = useState<Region>("interior");
  const { run, pending } = useRun();
  const { ask, dialog } = useConfirm(pending);

  useEffect(() => {
    if (!canEdit) return;
    const open = () => setEdit(blank(uf || "SP"));
    window.addEventListener("carrier:new", open);
    return () => window.removeEventListener("carrier:new", open);
  }, [canEdit, uf]);

  const ufsWith = useMemo(() => [...new Set(rows.map((r) => r.uf))].sort(), [rows]);
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const shown = useMemo(() => {
    const t = norm(q.trim());
    const list = rows.filter((r) => (!uf || r.uf === uf) && (!mode || r.mode === mode) && (!status || (status === "ativa") === r.active) && (!t || norm([r.name, r.contact, r.note].filter(Boolean).join(" ")).includes(t)));
    const by = (v: (r: CarrierRow) => number | null) => (a: CarrierRow, b: CarrierRow) => (v(a) ?? 1e9) - (v(b) ?? 1e9) || a.name.localeCompare(b.name);
    if (sort === "nome") list.sort((a, b) => a.name.localeCompare(b.name) || a.uf.localeCompare(b.uf));
    else if (sort === "capital") list.sort(by((r) => r.capitalPct));
    else if (sort === "interior") list.sort(by((r) => r.interiorPct));
    else if (sort === "prazo") list.sort(by((r) => r.capitalDays));
    return list;
  }, [rows, uf, mode, status, sort, q]);
  const order = parseMoneyToCents(calcValue);
  const redList = uf ? shown.filter((r) => r.active && r.mode === "RED") : [];
  const calc = uf && order ? shown.filter((r) => r.active && r.mode !== "RED").map((r) => ({ r, e: estimateFreight(r, region, order) })).filter((x) => x.e).sort((a, b) => a.e!.cents - b.e!.cents) : [];
  const groups = useMemo(() => { const m = new Map<string, CarrierRow[]>(); for (const r of shown) m.set(r.uf, [...(m.get(r.uf) ?? []), r]); const e = [...m.entries()]; return sort === "uf" ? e.sort(([a], [b]) => a.localeCompare(b)) : e; }, [shown, sort]);
  const flat = sort !== "uf";
  const on = [q.trim(), uf, mode, status].filter(Boolean).length + (sort !== "uf" ? 1 : 0);
  const clear = () => { setQ(""); setUf(""); setMode(""); setStatus(""); setSort("uf"); };
  const del = (r: CarrierRow) => ask({ title: "Excluir transportadora?", body: `${r.name} (${r.uf} · ${r.mode}) será excluída.`, label: "Sim, excluir", icon: Trash2, onConfirm: () => run(() => deleteCarrierAction(r.id), undefined, () => setEdit(null)) });
  const chip = (label: string, value: string, off: () => void) => <span key={label} className="inline-flex items-center gap-1 rounded-full bg-panel px-2.5 py-1 text-xs ring-1 ring-line"><b className="font-medium">{label}:</b> {value}<button type="button" aria-label={`Remover filtro ${label}`} onClick={off} className="ml-0.5 text-muted hover:text-ink"><X size={12} /></button></span>;

  const card = (r: CarrierRow, i: number, showUf: boolean) => (
    <li key={r.id} style={{ "--i": i % 12 } as React.CSSProperties} className={`${panelCls} card-in lift flex flex-col overflow-hidden ${r.active ? "" : "opacity-65"}`}>
      <div aria-hidden className="h-1.5" style={{ background: `linear-gradient(90deg, ${MODE_HEX[r.mode]}, color-mix(in srgb, ${MODE_HEX[r.mode]} 40%, transparent))` }} />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl text-sm font-bold text-white shadow-md" style={{ background: `linear-gradient(135deg, ${MODE_HEX[r.mode]}, color-mix(in srgb, ${MODE_HEX[r.mode]} 60%, #000))` }}>{r.uf}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold leading-tight">{r.name}</p>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs"><span className={`rounded-full px-2 py-0.5 font-bold ${MODE_STYLE[r.mode]}`}>{r.mode}</span>{showUf && <span className="figure rounded-md bg-sunk px-1.5 py-0.5 text-muted">{r.uf}</span>}{!r.active && <span className="rounded-full bg-danger/15 px-2 py-0.5 font-medium text-danger">inativa</span>}</p>
          </div>
          {canEdit && <button type="button" aria-label={`Editar ${r.name}`} title="Editar" className="rounded-xl border border-line p-2 text-muted transition hover:border-accent/50 hover:bg-accent/10 hover:text-accent" onClick={() => setEdit(toDraft(r))}><Pencil size={15} /></button>}
        </div>
        {r.mode === "RED" ? (
          <div className="rounded-xl border border-warn/40 bg-warn/10 px-3 py-2.5 text-xs leading-relaxed"><p className="mb-0.5 flex items-center gap-1.5 font-bold"><Truck size={13} aria-hidden /> Só até São Paulo · sem cobrança</p><p className="text-muted">Levamos o pedido por uma linha comum até SP. De lá, o cliente cuida do frete com a transportadora dele.</p></div>
        ) : <div className="grid grid-cols-3 gap-2 text-center">
          {([["Capital", r.capitalPct, r.capitalDays], ["Redondezas", r.aroundPct, r.aroundDays], ["Interior", r.interiorPct, r.interiorDays]] as const).map(([l, p, d]) => (
            <div key={l} className="rounded-xl bg-sunk/60 px-1 py-2"><p className="text-[11px] text-muted">{l}</p><p className="figure text-base font-bold">{pct(p)}</p><p className="flex items-center justify-center gap-0.5 text-[11px] text-muted"><Clock size={10} aria-hidden /> {days(d)}</p></div>
          ))}
        </div>}
        {(r.minCents != null || r.contact || r.note) && (
          <p className="mt-auto border-t border-line pt-2 text-xs text-muted">{[r.minCents != null && `Mínimo ${fmtBRL(r.minCents)}`, r.contact, r.note].filter(Boolean).join(" · ")}</p>
        )}
      </div>
    </li>
  );

  return (
    <div className="space-y-5">
      <FilterBar id="carriers" active={on} onClear={clear}
        search={<><Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden /><input aria-label="Buscar transportadora" className={`${inputCls} !rounded-xl !py-3 pl-11`} placeholder="Buscar por transportadora, contato ou observação" value={q} onChange={(e) => setQ(e.target.value)} /></>}
        chips={on ? <>{q.trim() && chip("Busca", `“${q.trim()}”`, () => setQ(""))}{uf && chip("Estado", uf, () => setUf(""))}{mode && chip("Frete", mode, () => setMode(""))}{status && chip("Situação", status === "ativa" ? "só ativas" : "só inativas", () => setStatus(""))}{sort !== "uf" && chip("Ordem", SORTS[sort], () => setSort("uf"))}</> : null}>
        <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
          <FilterGroup title="Tipo de frete"><div className="flex flex-wrap gap-1.5"><Pill on={mode === ""} onClick={() => setMode("")}>Todos</Pill>{(Object.keys(FREIGHT_MODES) as FreightMode[]).map((m) => <Pill key={m} on={mode === m} onClick={() => setMode(mode === m ? "" : m)} color={MODE_HEX[m]}>{m}</Pill>)}</div></FilterGroup>
          <FilterGroup title="Situação"><div className="flex flex-wrap gap-1.5">{([["", "Todas"], ["ativa", "Só ativas"], ["inativa", "Só inativas"]] as const).map(([k, l]) => <Pill key={k} on={status === k} onClick={() => setStatus(k)}>{l}</Pill>)}</div></FilterGroup>
          <FilterGroup title="Estado"><Select aria-label="Estado" className={inputCls} value={uf} onChange={(e) => setUf(e.target.value)}><option value="">Todos os estados</option>{ufsWith.map((u) => <option key={u}>{u}</option>)}</Select></FilterGroup>
          <FilterGroup title="Ordenar por" span="md:col-span-2 xl:col-span-3"><div className="flex flex-wrap gap-1.5">{(Object.keys(SORTS) as SortKey[]).map((k) => <Pill key={k} on={sort === k} onClick={() => setSort(k)}>{SORTS[k]}</Pill>)}</div></FilterGroup>
        </div>
      </FilterBar>

      <Panel icon={Calculator} hex={HEX} title="Frete estimado" hint="Escolha um estado nos filtros, digite o valor do pedido e veja da mais barata para a mais cara.">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <label className="block text-sm"><span className="mb-1 block text-muted">Estado</span><Select aria-label="Estado da calculadora" className={`${inputCls} !w-36`} value={uf} onChange={(e) => setUf(e.target.value)}><option value="">Escolher…</option>{ufsWith.map((u) => <option key={u}>{u}</option>)}</Select></label>
          <label className="block text-sm"><span className="mb-1 block text-muted">Valor do pedido (R$)</span><input className={`${inputCls} !w-44 text-right`} inputMode="decimal" placeholder="12.500,00" value={calcValue} onChange={(e) => setCalcValue(e.target.value)} /></label>
          <div className="flex flex-wrap items-center gap-1.5 pb-0.5">{(Object.keys(REGIONS) as Region[]).map((r) => <Pill key={r} on={region === r} onClick={() => setRegion(r)}>{REGIONS[r]}</Pill>)}</div>
        </div>
        <div className="mt-4">
          {!uf || !order ? <p className="text-xs text-muted">Escolha o estado e digite o valor para comparar as transportadoras.</p> : calc.length === 0 ? <p className="text-sm text-muted">Nenhuma transportadora ativa com % cadastrado nessa região.</p> : (
            <ol className="space-y-1.5">{calc.map(({ r, e }, i) => <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-sunk/50 px-3 py-2 text-sm"><span className="grid size-6 place-items-center rounded-full bg-grad-soft text-xs font-bold text-accent">{i + 1}</span><span className={`rounded-full px-2 py-0.5 text-xs font-bold ${MODE_STYLE[r.mode]}`}>{r.mode}</span><b className="min-w-0 flex-1 truncate">{r.name}</b><span className="figure font-semibold">{fmtBRL(e!.cents)}</span><span className="text-xs text-muted">{e!.days != null ? `${e!.days} d.u.` : "prazo não informado"}</span></li>)}</ol>
          )}
          {redList.length > 0 && <p className="mt-3 rounded-xl border border-warn/40 bg-warn/10 px-3 py-2 text-xs"><b>Redespacho:</b> {redList.map((r) => r.name).join(", ")} — leva só até SP, sem cobrança. De SP em diante o cliente cuida do frete.</p>}
        </div>
      </Panel>

      <p className="text-sm font-medium text-muted">{shown.length} {shown.length === 1 ? "transportadora" : "transportadoras"}{on ? " com esses filtros" : ""}</p>

      {flat ? <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{shown.map((r, i) => card(r, i, true))}</ul> : groups.map(([u, list]) => (
        <section key={u} className="space-y-2.5">
          <h2 className="display flex items-center gap-2 text-lg"><span className="grid size-8 place-items-center rounded-lg bg-grad-soft text-xs font-bold text-accent">{u}</span><span className="text-sm font-normal text-muted">{list.length} {list.length === 1 ? "transportadora" : "transportadoras"}</span></h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{list.map((r, i) => card(r, i, false))}</ul>
        </section>
      ))}
      {shown.length === 0 && <p className={`${panelCls} p-10 text-center text-sm text-muted`}>{rows.length === 0 ? <>Nenhuma transportadora cadastrada ainda.{canEdit ? " Use “Nova transportadora” ou importe uma planilha." : ""}{canEdit && <Link href="/transportadoras/importar" className={`${btnGhost} ml-2 inline-flex`}><FileUp size={15} aria-hidden /> Importar</Link>}</> : "Nenhuma transportadora com esses filtros."}</p>}
      {edit && <Editor d={edit} setD={setEdit} onClose={() => setEdit(null)} onDelete={edit.id ? () => { const r = rows.find((x) => x.id === edit.id); if (r) del(r); } : undefined} />}
      {dialog}
    </div>
  );
}
