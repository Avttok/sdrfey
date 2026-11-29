"use client";

import { useState } from "react";
import { btnGhost, btnPrimary, inputCls } from "@/components/ui";
import { useRun } from "@/components/use-run";
import { clearMyEoxKeyAction, saveMyEoxKeyAction } from "@/modules/eox/user-actions";

/** Login e chave de acesso (webservice) da EOX de quem está logado. A chave fica criptografada e nunca volta para a tela. */
export function MyEoxForm({ username, hasKey }: { username: string; hasKey: boolean }) {
  const [u, setU] = useState(username);
  const [k, setK] = useState("");
  const { run, pending } = useRun();
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await saveMyEoxKeyAction(u, k); if (r.ok) setK(""); return r; }); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium">Usuário da EOX<input className={`${inputCls} mt-1`} maxLength={80} autoComplete="off" value={u} onChange={(e) => setU(e.target.value)} placeholder="Ex.: ruan.carlos" /></label>
        <label className="block text-sm font-medium">Chave de acesso<input className={`${inputCls} mt-1`} type="password" maxLength={80} autoComplete="new-password" value={k} onChange={(e) => setK(e.target.value)} placeholder={hasKey ? "•••••••• (guardada)" : "Chave de acesso da EOX"} /></label>
      </div>
      <p className="text-xs text-muted">A chave de acesso fica no seu perfil da EOX (Minhas preferências). Não é a senha de login. A EOX confere na hora e a chave é guardada criptografada.</p>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={btnPrimary} disabled={pending || !u.trim() || !k.trim()}>Conferir e salvar</button>
        {hasKey && <button type="button" className={btnGhost} disabled={pending} onClick={() => run(async () => { const r = await clearMyEoxKeyAction(); if (r.ok) { setU(""); setK(""); } return r; })}>Remover</button>}
      </div>
    </form>
  );
}
