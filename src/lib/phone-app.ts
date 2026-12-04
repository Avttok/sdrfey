/** App VocallPhone do computador: escuta só em 127.0.0.1 (porta fixa) e só aceita pedidos vindos deste site (confere a origem). */
const BASE = "http://127.0.0.1:47831";

/** O app está aberto neste computador? */
export async function phoneAppUp(): Promise<boolean> {
  try { const r = await fetch(`${BASE}/ping`, { signal: AbortSignal.timeout(1500) }); return !!(await r.json()).ok; } catch { return false; }
}

/** Pede ao app para discar. true = o app aceitou e vai ligar. Nunca lança: sem app, devolve false. */
export async function dialViaApp(digits: string): Promise<boolean> {
  try {
    const r = await fetch(`${BASE}/dial`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ number: digits }), signal: AbortSignal.timeout(3000) });
    return !!(await r.json()).ok;
  } catch { return false; }
}

/** Pede ao app para desligar a ligação em andamento (o app clica no botão vermelho dele). Nunca lança. */
export async function hangupViaApp(): Promise<{ ok: boolean; reason?: string }> {
  try {
    const r = await fetch(`${BASE}/hangup`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(3000) });
    return (await r.json()) as { ok: boolean; reason?: string };
  } catch { return { ok: false, reason: "O app não respondeu neste computador." }; }
}

/** Pede ao app para liberar a central AGORA com o resultado já salvo na EOX (qualifica pelo canal do próprio app). Nunca lança. */
export async function releaseViaApp(text: string, id: string | null): Promise<{ ok: boolean; reason?: string }> {
  try {
    const r = await fetch(`${BASE}/release`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, id: id ?? "" }), signal: AbortSignal.timeout(2500) });
    return (await r.json()) as { ok: boolean; reason?: string };
  } catch { return { ok: false, reason: "app não respondeu" }; }
}
