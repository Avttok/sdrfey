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
    const MIN = 0.62;
    const fit = () => {
      if (!main) return;
      const bs = boxes();
      delete r.dataset.fitScroll;
      const apply = (z: number) => bs.forEach((b) => { b.style.zoom = String(z); });
      const over = () => main.scrollHeight > main.clientHeight + 1 || main.scrollWidth > main.clientWidth + 1 || bs.some((b) => b.scrollHeight > b.clientHeight + 2 && b.clientHeight > 0);
      let z = 1;
      apply(1);
      /* Reduz aos poucos até caber (o espaçamento fixo não escala junto, então uma conta só não basta). */
      for (let i = 0; i < 8 && over() && z > MIN; i++) {
        const ratio = Math.min(main.clientHeight / Math.max(main.scrollHeight, 1), main.clientWidth / Math.max(main.scrollWidth, 1), ...bs.filter((b) => b.clientHeight > 0 && b.scrollHeight > b.clientHeight + 2).map((b) => b.clientHeight / b.scrollHeight));
        z = Math.max(MIN, z * Math.min(ratio, 0.97) * 0.99);
        apply(z);
      }
      /* Tela pequena demais para reduzir mais sem ficar ilegível: para de encolher e libera a rolagem do conteúdo. */
      if (over()) r.dataset.fitScroll = "1";
    };
    /** dvh erra em alguns navegadores de tablet/celular (barras que sobem e descem): usa a altura realmente visível. */
    const setH = () => { r.style.setProperty("--fit-h", `${Math.round(window.visualViewport?.height ?? window.innerHeight)}px`); };
    setH();
    const sched = () => { setH(); cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); };
    sched();
    const timers = [300, 1000, 2500].map((t) => setTimeout(sched, t));
    document.fonts?.ready.then(sched).catch(() => {});
    window.addEventListener("resize", sched);
    window.visualViewport?.addEventListener("resize", sched);
    window.addEventListener("orientationchange", sched);
    const ro = main ? new ResizeObserver(sched) : null;
    if (main) ro?.observe(main);
    const mo = main ? new MutationObserver(sched) : null;
    if (main) mo?.observe(main, { childList: true, subtree: true });
    return () => {
      timers.forEach(clearTimeout); delete r.dataset.fit; delete r.dataset.fitScroll; cancelAnimationFrame(raf); window.removeEventListener("resize", sched); window.visualViewport?.removeEventListener("resize", sched); window.removeEventListener("orientationchange", sched); r.style.removeProperty("--fit-h"); ro?.disconnect(); mo?.disconnect();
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
