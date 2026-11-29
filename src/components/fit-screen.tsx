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

/** Atendimento do Shuffler: painéis de vidro com pouco desfoque, para a chuva do fundo aparecer por trás deles. */
export function AmbientFlag() {
  useEffect(() => {
    const r = document.documentElement;
    r.dataset.ambient = "1";
    return () => { delete r.dataset.ambient; };
  }, []);
  return null;
}
