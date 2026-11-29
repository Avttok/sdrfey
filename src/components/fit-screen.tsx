"use client";

import { useEffect } from "react";

/** Telas iniciais (Shuffler, Dial Burner): a página cabe na tela do aparelho, com o rodapé "Made by" sempre à vista, sem rolar. */
export function FitScreen() {
  useEffect(() => {
    const r = document.documentElement;
    r.dataset.fit = "1";
    const main = document.querySelector<HTMLElement>(".app-col > main");
    const boxes = () => Array.from(main?.children ?? []).filter((e): e is HTMLElement => e instanceof HTMLElement && getComputedStyle(e).position !== "fixed");
    let raf = 0;
    /** Se o conteúdo não cabe na área livre (tela baixa), reduz tudo na mesma proporção em vez de cortar. */
    const fit = () => {
      if (!main) return;
      const bs = boxes();
      bs.forEach((b) => { b.style.zoom = "1"; });
      const need = main.scrollHeight, have = main.clientHeight, needW = main.scrollWidth, haveW = main.clientWidth;
      const z = Math.min(1, have / Math.max(need, 1), haveW / Math.max(needW, 1));
      const v = z < 0.995 ? String(Math.max(0.35, z * 0.99)) : "1";
      bs.forEach((b) => { b.style.zoom = v; });
    };
    const sched = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); };
    sched();
    window.addEventListener("resize", sched);
    const ro = main ? new ResizeObserver(sched) : null;
    if (main) ro?.observe(main);
    const mo = main ? new MutationObserver(sched) : null;
    if (main) mo?.observe(main, { childList: true, subtree: true });
    return () => {
      delete r.dataset.fit; cancelAnimationFrame(raf); window.removeEventListener("resize", sched); ro?.disconnect(); mo?.disconnect();
      boxes().forEach((b) => { b.style.zoom = ""; });
    };
  }, []);
  return null;
}

/** Atendimento do Shuffler: painéis de vidro com pouco desfoque, para a chuva do fundo aparecer por trás deles. */
export function AmbientFlag() {
  useEffect(() => {
    const r = document.documentElement;
    r.dataset.ambient = "1";
    return () => { delete r.dataset.ambient; };
  }, []);
  return null;
}
