"use client";

/**
 * Roda `cb` depois de `ms` SEM nenhuma ação da pessoa na página (clique, toque, tecla, rolagem).
 * Qualquer ação reinicia a contagem. Devolve a função que cancela.
 */
export function onIdle(ms: number, cb: () => void): () => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  const arm = () => { if (t) clearTimeout(t); t = setTimeout(() => { cleanup(); cb(); }, ms); };
  const evs = ["pointerdown", "keydown", "wheel", "touchstart"] as const;
  const cleanup = () => { if (t) clearTimeout(t); evs.forEach((e) => window.removeEventListener(e, arm, true)); };
  evs.forEach((e) => window.addEventListener(e, arm, true));
  arm();
  return cleanup;
}
