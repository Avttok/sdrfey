"use client";

import { useEffect } from "react";

/** Telas iniciais (Shuffler, Dial Burner): a página cabe na tela do aparelho, com o rodapé "Made by" sempre à vista, sem rolar. */
export function FitScreen() {
  useEffect(() => {
    const r = document.documentElement;
    r.dataset.fit = "1";
    return () => { delete r.dataset.fit; };
  }, []);
  return null;
}
