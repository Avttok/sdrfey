"use client";

import { CheckCircle2, CircleSlash, Loader2, LogOut, PlugZap, Save, Search } from "lucide-react";
import { useState } from "react";
import { btnGhost, btnPrimary, inputCls, panelCls } from "@/components/ui";
import { useRun } from "@/components/use-run";
import { eoxConnectAction, eoxDisconnectAction, eoxTryLookupAction, saveEoxConfigAction, testEoxAction } from "@/modules/eox/actions";
import type { EoxConfig } from "@/modules/eox/config";

export function EoxConnection({ initial, hasKey: hadKey }: { initial: EoxConfig; hasKey: boolean }) {
  const [c, setC] = useState(initial);
  // o que está salvo agora (a chave nunca volta do servidor: só sabemos se existe)
  const [base, setBase] = useState(initial);
  const [hasKey, setHasKey] = useState(hadKey);
  const [fields, setFields] = useState<{ name: string; label: string }[] | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<"test" | "sync" | null>(null);
  const { run, pending } = useRun();
  const set = <K extends keyof EoxConfig>(k: K, v: EoxConfig[K]) => setC({ ...c, [k]: v });
  const dirty = JSON.stringify(c) !== JSON.stringify(base);
  const [q, setQ] = useState("");
  const [look, setLook] = useState<{ ok: boolean; text: string } | null>(null);
  const logged = base.on && !!base.baseUrl && !!base.username && hasKey && !!base.cnpjField;
  const connect = () => run(async () => {
    const r = await eoxConnectAction(c);
    if (r.ok) { const saved = { ...c, accessKey: "", on: !!(r.cnpjField || c.cnpjField), cnpjField: r.cnpjField || c.cnpjField }; setBase(saved); setC(saved); setHasKey(true); setFields(r.fields ?? null); }
    return r;
  });
  const cand = (fields ?? []).filter((f) => /cnpj|cpf|documento|c[oó]digo|account_?no|n[uú]mero/i.test(`${f.label} ${f.name}`));

  return (
    <div className="space-y-4">
      <section className={`${panelCls} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`grid size-11 place-items-center rounded-2xl ${logged ? "bg-ok/15 text-ok" : "bg-warn/15 text-warn"}`}>{logged ? <CheckCircle2 size={22} aria-hidden /> : <CircleSlash size={22} aria-hidden />}</span>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">{logged ? `Conta EOX conectada: ${base.username}` : "Conta EOX não conectada"}</h2>
            <p className="text-sm text-muted">{logged ? `${base.baseUrl} — o sistema fica logado e consulta o Código EOX (o “record” do cadastro) de cada lead ao ligar, e usa nele o parent_id da qualificação.` : "Entre com a sua conta da EOX uma vez: o sistema guarda o acesso no servidor e consulta os Códigos sempre que precisar."}</p>
          </div>
          {logged && <button type="button" className={btnGhost} disabled={pending} onClick={() => run(async () => { const r = await eoxDisconnectAction(); if (r.ok) { setBase({ ...base, on: false }); setC({ ...c, on: false }); setHasKey(false); } return r; })}><LogOut size={16} aria-hidden /> Sair da conta</button>}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-sm sm:col-span-3">Endereço da EOX<input className={inputCls} value={c.baseUrl} onChange={(e) => set("baseUrl", e.target.value)} placeholder="https://fey.vocallcontact.com.br" /></label>
          <label className="text-sm sm:col-span-1">Usuário<input className={inputCls} autoComplete="off" value={c.username} onChange={(e) => set("username", e.target.value)} /></label>
          <label className="text-sm sm:col-span-2">Chave de acesso (EOX &gt; Minhas preferências)<input className={inputCls} type="password" autoComplete="new-password" value={c.accessKey} onChange={(e) => set("accessKey", e.target.value)} placeholder={hasKey ? "•••••• guardada (deixe vazio para manter)" : "Cole a chave de acesso"} /></label>
        </div>
        <button type="button" className={btnPrimary} disabled={pending || !c.baseUrl || !c.username || (!c.accessKey && !hasKey)} onClick={connect}>{pending ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <PlugZap size={16} aria-hidden />} {logged ? "Reconectar" : "Entrar e ligar a consulta"}</button>
        {logged && (
          <div className="space-y-2 border-t border-line pt-4">
            <p className="text-sm font-semibold">Teste: digite um CNPJ ou um ID EOX</p>
            <div className="flex flex-wrap gap-2">
              <input className={`${inputCls} max-w-xs`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="00.000.000/0000-00" />
              <button type="button" className={btnGhost} disabled={!q.trim()} onClick={async () => { const r = await eoxTryLookupAction(q); setLook({ ok: r.ok, text: r.message ?? "" }); }}><Search size={16} aria-hidden /> Procurar na EOX</button>
            </div>
            {look && <p role="status" className={`text-sm ${look.ok ? "text-ok" : "text-danger"}`}>{look.text}</p>}
          </div>
        )}
      </section>
      <section className={`${panelCls} space-y-4 p-5`}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1"><h2 className="font-semibold">Conexão com a EOX</h2><p className="text-sm text-muted">Usuário e chave da API da EOX. Com ela, o sistema acha o cadastro de cada lead (Código EOX), em lotes ou na hora da ligação.</p></div>
          <button type="button" role="switch" aria-checked={c.on} aria-label="Integração com a EOX" onClick={() => set("on", !c.on)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${c.on ? "bg-ok" : "bg-line"}`}><span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${c.on ? "left-[1.5rem]" : "left-0.5"}`} /></button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm sm:col-span-2">Endereço da EOX<input className={inputCls} value={c.baseUrl} onChange={(e) => set("baseUrl", e.target.value)} placeholder="https://fey.vocallcontact.com.br" /></label>
          <label className="text-sm">Usuário da EOX<input className={inputCls} autoComplete="off" value={c.username} onChange={(e) => set("username", e.target.value)} /></label>
          <label className="text-sm">Chave de acesso<input className={inputCls} type="password" autoComplete="new-password" value={c.accessKey} onChange={(e) => set("accessKey", e.target.value)} placeholder={hasKey ? "•••••• (deixe vazio para manter)" : "Na EOX: Minhas preferências → Chave de acesso"} /></label>
          <label className="text-sm">Módulo dos clientes<input className={inputCls} value={c.module} onChange={(e) => set("module", e.target.value)} /><span className="text-xs text-muted">Padrão: Accounts (o mesmo do link <code>module=Accounts</code>).</span></label>
          <label className="text-sm">Campo do CNPJ<input className={inputCls} value={c.cnpjField} onChange={(e) => set("cnpjField", e.target.value)} placeholder="Ex.: cf_850" /><span className="text-xs text-muted">Use “Testar conexão” para listar os campos e escolher.</span></label>
          <label className="text-sm">Campo do ID EOX <span className="text-xs text-muted">(opcional)</span><input className={inputCls} value={c.codeField} onChange={(e) => set("codeField", e.target.value)} placeholder="Ex.: account_no" /><span className="text-xs text-muted">O “ID EOX” do cliente (ex.: 117805). A busca tenta primeiro por ele e, se não achar, pelo CNPJ.</span></label>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-panel/60 p-3">
          <div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">Qualificar pelo discador (módulo)</h3><p className="text-xs text-muted">Ligado: quem guardou o acesso à EOX em Minha conta vê o botão “Qualificar” no fim da ligação, que salva o Atendimento direto na EOX (com o código da ligação) e libera o ramal. Só aparece para lead com cadastro na EOX. Desligado: tudo como antes, abrindo a EOX.</p></div>
          <button type="button" role="switch" aria-checked={c.qualifyApi} aria-label="Qualificar pelo discador" onClick={() => set("qualifyApi", !c.qualifyApi)} className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${c.qualifyApi ? "bg-ok" : "bg-line"}`}><span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${c.qualifyApi ? "left-[1.5rem]" : "left-0.5"}`} /></button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnPrimary} disabled={pending || !dirty} onClick={() => run(() => saveEoxConfigAction(c), undefined, () => { const saved = { ...c, accessKey: "" }; setBase(saved); setC(saved); setHasKey(hasKey || !!c.accessKey); })}><Save size={15} aria-hidden /> Salvar</button>
          <button type="button" className={btnGhost} disabled={busy !== null || dirty} onClick={async () => { setBusy("test"); const r = await testEoxAction(); setBusy(null); setMsg({ ok: r.ok, text: r.message ?? "" }); setFields(r.fields ?? null); }}>{busy === "test" ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <PlugZap size={14} aria-hidden />} Testar conexão</button>
        </div>
        {dirty && <p className="text-xs text-muted">Salve antes de testar.</p>}
        {msg && <p role="status" className={`text-sm ${msg.ok ? "text-ok" : "text-danger"}`}>{msg.text}</p>}
        {fields && (
          <div className="space-y-2">
            <p className="text-sm font-semibold">{cand.length ? "Campos que parecem ser o CNPJ ou o código (escolha para que serve cada um):" : "Nenhum campo com “CNPJ” no nome. Todos os campos:"}</p>
            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-auto">
              {(cand.length ? cand : fields).map((f) => (
                <span key={f.name} className="inline-flex items-center gap-1 rounded-full border border-line bg-sunk py-0.5 pl-2.5 pr-1 text-xs">{f.label} <code>{f.name}</code>
                  <button type="button" onClick={() => set("cnpjField", f.name)} className={`rounded-full px-2 py-0.5 font-semibold ${c.cnpjField === f.name ? "bg-accent text-on-accent" : "bg-panel hover:bg-accent/15"}`}>CNPJ</button>
                  <button type="button" onClick={() => set("codeField", f.name)} className={`rounded-full px-2 py-0.5 font-semibold ${c.codeField === f.name ? "bg-accent text-on-accent" : "bg-panel hover:bg-accent/15"}`}>Código</button>
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

    </div>
  );
}
