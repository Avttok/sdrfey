"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { useRun } from "@/components/use-run";
import { deleteReleaseAction, setReleaseActiveAction } from "@/modules/phone/admin-actions";

type Rel = { id: number; build: number; size: number; notes: string | null; active: boolean; ready: boolean; createdAt: string };
type Comp = { id: number; name: string; label: string | null; lastUsedAt: string | null; build: number | null; version: string | null; info: Record<string, string> };
const fmt = (s: string | null) => (s ? new Date(s).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "nunca");
const mb = (n: number) => `${(n / 1048576).toFixed(1)} MB`;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Publicar o app.asar do VocallPhone (os computadores baixam sozinhos) e ver quem está com qual versão. */
export function PhoneAppAdmin({ releases, computers }: { releases: Rel[]; computers: Comp[] }) {
  const router = useRouter();
  const { run, pending } = useRun();
  const next = Math.max(0, ...releases.map((r) => r.build)) + 1;
  const [build, setBuild] = useState(String(next));
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function publish() {
    if (!file) return;
    setBusy(true);
    try {
      setMsg("Calculando…");
      const buf = await file.arrayBuffer();
      const sha256 = hex(await crypto.subtle.digest("SHA-256", buf));
      const init = await fetch("/api/phone/release?step=init", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ build: Number(build), sha256, size: buf.byteLength, notes }) }).then((r) => r.json());
      if (!init.ok) throw new Error(init.message || "Não foi possível iniciar.");
      const n = Math.ceil(buf.byteLength / init.chunk);
      for (let i = 0; i < n; i++) {
        setMsg(`Enviando ${i + 1}/${n}…`);
        const part = buf.slice(i * init.chunk, (i + 1) * init.chunk);
        const r = await fetch(`/api/phone/release?step=chunk&id=${init.id}&idx=${i}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: part }).then((x) => x.json());
        if (!r.ok) throw new Error(r.message || "Falha ao enviar um pedaço.");
      }
      setMsg("Conferindo…");
      const done = await fetch(`/api/phone/release?step=done&id=${init.id}`, { method: "POST" }).then((r) => r.json());
      if (!done.ok) throw new Error(done.message || "O arquivo não conferiu.");
      setMsg(`Build ${done.build} publicada. Os computadores baixam sozinhos e valem no próximo início do app.`);
      setFile(null); setNotes(""); router.refresh();
    } catch (e) { setMsg(e instanceof Error ? e.message : "Falhou."); }
    setBusy(false);
  }

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-2xl border border-line bg-panel p-4">
        <h2 className="font-semibold">Publicar uma versão do app</h2>
        <p className="text-xs text-muted">Escolha o <code>app.asar</code> novo. Os computadores com o app conferem a cada 6 horas, baixam, conferem o hash e passam a usar a versão no próximo início. Se a versão nova não abrir, o app volta sozinho para a anterior. O número da build tem de ser maior que o da versão que já está nos computadores.</p>
        <div className="flex flex-wrap gap-2">
          <input type="file" accept=".asar" className={`${inputCls} min-w-0 flex-1`} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          <input className={`${inputCls} w-24`} inputMode="numeric" value={build} onChange={(e) => setBuild(e.target.value.replace(/\D/g, ""))} aria-label="Número da build" />
          <input className={`${inputCls} min-w-0 flex-[2]`} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="O que mudou (opcional)" />
          <button type="button" className={btnPrimary} disabled={busy || !file || !build} onClick={publish}>Publicar</button>
        </div>
        {msg && <p className="text-sm">{msg}</p>}
      </section>

      <section className="space-y-2 rounded-2xl border border-line bg-panel p-4">
        <h2 className="font-semibold">Versões publicadas</h2>
        <ul className="space-y-1.5">
          {releases.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="min-w-0 flex-1">Build {r.build} <span className="text-xs text-muted">· {mb(r.size)} · {fmt(r.createdAt)}{r.notes ? ` · ${r.notes}` : ""}{!r.ready ? " · incompleta" : ""}</span></span>
              <button type="button" className={btnGhost} disabled={pending} onClick={() => run(() => setReleaseActiveAction(r.id, !r.active))}>{r.active ? "Desativar" : "Ativar"}</button>
              <button type="button" className={btnGhost} disabled={pending} onClick={() => { if (confirm(`Apagar a build ${r.build}?`)) run(() => deleteReleaseAction(r.id)); }}>Apagar</button>
            </li>
          ))}
          {!releases.length && <li className="text-xs text-muted">Nenhuma versão publicada ainda.</li>}
        </ul>
      </section>

      <section className="space-y-2 rounded-2xl border border-line bg-panel p-4">
        <h2 className="font-semibold">Computadores conectados</h2>
        <p className="text-xs text-muted">Cada computador aparece com a chave gerada em Minha conta. “Última vez” é a última conversa do app com o SDR Fey.</p>
        <ul className="space-y-1.5">
          {computers.map((c) => (
            <li key={c.id} className="text-sm"><span className="font-medium">{c.name}</span> <span className="text-xs text-muted">· {c.label || "sem nome"} · última vez {fmt(c.lastUsedAt)} · {c.version ? `v${c.version}` : "versão desconhecida"}{c.build != null ? ` · build ${c.build}` : ""}{c.info.so ? ` · ${c.info.so}` : ""}{c.info.tela ? ` · ${c.info.tela}` : ""}</span></li>
          ))}
          {!computers.length && <li className="text-xs text-muted">Nenhuma chave ativa. Gere em Minha conta → Chave do app VocallPhone.</li>}
        </ul>
      </section>
    </div>
  );
}
