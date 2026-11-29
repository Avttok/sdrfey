import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

/** PDF: no máximo estas linhas por tabela (acima disso a planilha é o formato certo). */
export const PDF_MAX_ROWS = 5000;

export type PdfSection = { name: string; headers: string[]; rows: string[][]; /** colunas alinhadas à direita (números) */ right?: boolean[]; note?: string };
export type PdfInput = { title: string; subtitle?: string; summary?: [string, string][]; sections: PdfSection[] };

const W = 842, H = 595, M = 30, ROW = 14, HEAD = 18, SIZE = 7.5;
const ACC = rgb(0.31, 0.275, 0.9), INK = rgb(0.12, 0.16, 0.23), MUTED = rgb(0.4, 0.45, 0.53), ZEBRA = rgb(0.965, 0.97, 0.985), LINE = rgb(0.88, 0.9, 0.94);
const CP1252 = new Set([0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178]);

/** A fonte padrão do PDF só entende Latin-1 (acentos do português incluídos); o resto vira "?". */
function safe(s: string): string {
  let out = "";
  for (const ch of s.replace(/[\r\n\t]+/g, " ")) { const c = ch.codePointAt(0)!; out += (c >= 32 && c < 127) || (c >= 160 && c <= 255) || CP1252.has(c) ? ch : c < 32 || (c >= 127 && c < 160) ? "" : "?"; }
  return out;
}
function fit(font: PDFFont, text: string, width: number, size: number): string {
  const t = safe(text);
  if (font.widthOfTextAtSize(t, size) <= width) return t;
  let lo = 0, hi = t.length;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (font.widthOfTextAtSize(t.slice(0, mid) + "…", size) <= width) lo = mid; else hi = mid - 1; }
  return t.slice(0, lo) + "…";
}

/** Larguras naturais de cada coluna (limitadas para uma observação longa não comer a página). */
function natural(font: PDFFont, bold: PDFFont, s: PdfSection, cols: number[], size: number): number[] {
  return cols.map((i) => {
    let w = bold.widthOfTextAtSize(safe(s.headers[i]), size);
    for (const r of s.rows.slice(0, 120)) w = Math.max(w, font.widthOfTextAtSize(safe(r[i] ?? ""), size));
    return Math.min(i === 0 ? 150 : 120, Math.max(34, w + 10));
  });
}

/**
 * Divide as colunas em faixas que cabem na largura. A primeira coluna (quem/qual) se repete em todas as faixas, para a linha
 * continuar identificável. Antes de dividir, encolhe até 25% a largura de cada coluna.
 */
function plan(font: PDFFont, bold: PDFFont, s: PdfSection): number[][] {
  const usable = W - 2 * M;
  const all = s.headers.map((_, i) => i);
  const nat = natural(font, bold, s, all, SIZE);
  if (nat.reduce((a, b) => a + b, 0) * 0.75 <= usable) return [all];
  const bands: number[][] = [];
  let cur: number[] = [0], sum = nat[0];
  for (let i = 1; i < all.length; i++) {
    if (cur.length > 1 && (sum + nat[i]) * 0.75 > usable) { bands.push(cur); cur = [0]; sum = nat[0]; }
    cur.push(i); sum += nat[i];
  }
  if (cur.length > 1 || !bands.length) bands.push(cur);
  return bands;
}

export async function buildPdf(input: PdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(safe(input.title)); doc.setCreator("SDR FEY"); doc.setProducer("SDR FEY");
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const when = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }).format(new Date());
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const text = (t: string, x: number, yy: number, o: { f?: PDFFont; size?: number; color?: ReturnType<typeof rgb> } = {}) => page.drawText(safe(t), { x, y: yy, font: o.f ?? font, size: o.size ?? SIZE, color: o.color ?? INK });
  /** Páginas seguintes levam uma faixa fina com o título: quem folheia sabe de que relatório é. */
  const newPage = () => {
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 26, width: W, height: 26, color: ACC });
    text(fit(bold, input.title, W - 2 * M, 9), M, H - 17, { f: bold, size: 9, color: rgb(1, 1, 1) });
    y = H - 26 - 22;
  };

  page.drawRectangle({ x: 0, y: H - 64, width: W, height: 64, color: ACC });
  text(fit(bold, input.title, W - 2 * M, 20), M, H - 34, { f: bold, size: 20, color: rgb(1, 1, 1) });
  text(fit(font, input.subtitle ?? `Gerado em ${when}`, W - 2 * M, 9), M, H - 52, { size: 9, color: rgb(0.9, 0.92, 1) });
  y = H - 64 - 18;
  if (input.summary?.length) {
    // números-chave em cartões: 4 por linha
    const cols = 4, gap = 10, cw = (W - 2 * M - gap * (cols - 1)) / cols, ch = 42;
    input.summary.forEach(([k, v], i) => {
      const col = i % cols;
      if (col === 0 && i > 0) y -= ch + gap;
      if (y - ch < M + 30) { newPage(); }
      const x = M + col * (cw + gap);
      page.drawRectangle({ x, y: y - ch, width: cw, height: ch, color: ZEBRA, borderColor: LINE, borderWidth: 0.6 });
      page.drawRectangle({ x, y: y - ch, width: 3, height: ch, color: ACC });
      const main = v.replace(/\s{2,}\(.*\)$/, ""), hint = v.match(/\((.*)\)$/)?.[1];
      text(fit(font, k, cw - 14, 7), x + 9, y - 12, { size: 7, color: MUTED });
      text(fit(bold, main, cw - 14, 12), x + 9, y - 25, { f: bold, size: 12 });
      if (hint) text(fit(font, hint, cw - 14, 6.5), x + 9, y - 34, { size: 6.5, color: MUTED });
    });
    y -= ch + 22;
  }

  for (const s of input.sections) {
    const bands = plan(font, bold, s);
    bands.forEach((band, bi) => {
      if (y < M + 90) newPage();
      const extra = band.slice(bands.length > 1 ? 1 : 0);
      const label = `${s.name} · ${s.rows.length.toLocaleString("pt-BR")} linha${s.rows.length === 1 ? "" : "s"}${bands.length > 1 ? ` · parte ${bi + 1} de ${bands.length} (${s.headers[extra[0]]} a ${s.headers[extra[extra.length - 1]]})` : ""}`;
      page.drawRectangle({ x: M, y: y - 3, width: 3, height: 14, color: ACC });
      text(fit(bold, label, W - 2 * M - 10, 11), M + 9, y, { f: bold, size: 11, color: INK }); y -= 6;
      if (s.note && bi === 0) { y -= 10; text(s.note, M + 9, y, { size: 8, color: MUTED }); }
      y -= 10;
      const nat = natural(font, bold, s, band, SIZE);
      const total = nat.reduce((a, b) => a + b, 0);
      const k = total > W - 2 * M ? (W - 2 * M) / total : Math.min(1.35, (W - 2 * M) / total);
      const ws = nat.map((w) => w * k);
      const tw = ws.reduce((a, b) => a + b, 0);
      const cell = (c: number, j: number, x: number, t: string, f: PDFFont, yy: number, color = INK) => {
        const shown = fit(f, t, ws[j] - 8, SIZE);
        text(shown, s.right?.[c] ? x + ws[j] - 4 - f.widthOfTextAtSize(shown, SIZE) : x + 4, yy, { f, color });
      };
      const header = () => {
        page.drawRectangle({ x: M, y: y - HEAD + 4, width: tw, height: HEAD, color: INK });
        let x = M;
        band.forEach((c, j) => { cell(c, j, x, s.headers[c], bold, y - 8, rgb(1, 1, 1)); x += ws[j]; });
        y -= HEAD;
      };
      header();
      s.rows.forEach((r, ri) => {
        if (y < M + 24) { newPage(); header(); }
        if (ri % 2) page.drawRectangle({ x: M, y: y - ROW + 4, width: tw, height: ROW, color: ZEBRA });
        let x = M;
        band.forEach((c, j) => { cell(c, j, x, r[c] ?? "", c === 0 ? bold : font, y - 7); x += ws[j]; });
        page.drawLine({ start: { x: M, y: y - ROW + 4 }, end: { x: M + tw, y: y - ROW + 4 }, thickness: 0.3, color: LINE });
        y -= ROW;
      });
      if (!s.rows.length) { text("Nenhum registro.", M + 4, y - 7, { size: 8, color: MUTED }); y -= ROW; }
      y -= 22;
    });
  }
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 24 }, end: { x: W - M, y: 24 }, thickness: 0.4, color: LINE });
    p.drawText(`SDR FEY · ${when}`, { x: M, y: 12, size: 7, font, color: MUTED });
    const t = `Página ${i + 1} de ${pages.length}`;
    p.drawText(t, { x: W - M - font.widthOfTextAtSize(t, 7), y: 12, size: 7, font, color: MUTED });
  });
  return doc.save();
}
