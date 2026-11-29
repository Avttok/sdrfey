/**
 * Preenche as variáveis de um modelo de e-mail.
 * {meu_nome} {empresa} {cidade} {representante} {contato}
 * Com alternativa quando faltar o dado: {contato|tudo bem} → "Maria" ou, sem contato, "tudo bem".
 */
export type TemplateVars = Partial<Record<"meu_nome" | "empresa" | "cidade" | "representante" | "contato", string | null>>;

export const TEMPLATE_VARIABLES = ["meu_nome", "empresa", "cidade", "representante", "contato"] as const;

export function renderTemplate(text: string, vars: TemplateVars): string {
  return text.replace(/\{(\w+)(?:\|([^}]*))?\}/g, (whole, key: string, fallback?: string) => {
    if (!(TEMPLATE_VARIABLES as readonly string[]).includes(key)) return whole;
    const v = vars[key as keyof TemplateVars]?.trim();
    return v ? v : (fallback ?? "");
  });
}

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const ALLOWED_TAGS = new Set("a b strong i em u s br p div span font img ul ol li h1 h2 h3 blockquote hr table thead tbody tr td th sub sup".split(" "));
const VOID_TAGS = new Set(["br", "hr", "img"]);
/** Tags cujo CONTEÚDO também some (não basta tirar a tag). */
const DROP_WITH_CONTENT = /<\s*(script|style|iframe|object|embed|link|meta|svg|math|template|noscript|textarea|title|head)\b[\s\S]*?(?:<\s*\/\s*\1\s*>|$)/gi;
const ATTRS: Record<string, string[]> = {
  a: ["href", "title"], img: ["src", "alt", "width", "height"], font: ["color", "size", "face"],
  td: ["colspan", "rowspan", "align", "style"], th: ["colspan", "rowspan", "align", "style"],
  p: ["align", "style"], div: ["align", "style"], span: ["style"], h1: ["align", "style"], h2: ["align", "style"], h3: ["align", "style"], li: ["style"], blockquote: ["style"], table: ["style"], tr: ["style"], b: ["style"], strong: ["style"], i: ["style"], em: ["style"], u: ["style"],
};
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", colon: ":", tab: "\t", newline: "\n", lpar: "(", rpar: ")" };
/** Decodifica entidades como o navegador faz em atributos (para não deixar "&#106;avascript:" passar). */
function decodeEntities(v: string): string {
  return v.replace(/&#x([0-9a-f]+);?/gi, (_, h: string) => String.fromCodePoint(Math.min(parseInt(h, 16), 0x10ffff))).replace(/&#(\d+);?/g, (_, d: string) => String.fromCodePoint(Math.min(Number(d), 0x10ffff))).replace(/&([a-z]+);?/gi, (m, n: string) => NAMED[n.toLowerCase()] ?? m);
}
const attrEsc = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function safeUrl(raw: string, image: boolean): string | null {
  const v = decodeEntities(raw).replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, "");
  if (/^(https?:|mailto:|tel:)/i.test(v) || /^(#|\/(?!\/))/.test(v)) return raw.trim() === "" ? null : decodeEntities(raw).trim();
  if (image && /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(v)) return v;
  return null;
}
const SAFE_STYLE = new Set(["color", "background-color", "font-size", "font-weight", "font-style", "font-family", "text-decoration", "text-align", "line-height"]);
function safeStyle(raw: string): string | null {
  const out: string[] = [];
  for (const part of decodeEntities(raw).split(";")) {
    const i = part.indexOf(":"); if (i < 1) continue;
    const k = part.slice(0, i).trim().toLowerCase(), val = part.slice(i + 1).trim();
    if (!SAFE_STYLE.has(k) || !val || /url\s*\(|expression|javascript|@import|[<>\\{}]/i.test(val) || val.length > 80) continue;
    out.push(`${k}:${val}`);
  }
  return out.length ? out.join(";") : null;
}
const NUM = /^\d{1,4}%?$/;

/**
 * Limpa o HTML por lista permitida: lê cada tag de verdade (não por "achar e apagar"), mantém só as tags e atributos conhecidos,
 * confere o endereço dos links e imagens depois de decodificar entidades e escapa tudo o que sobra. Vale no servidor e no navegador.
 */
export function sanitizeHtml(html: string): string {
  const src = html.replace(/<!--[\s\S]*?(-->|$)/g, "").replace(DROP_WITH_CONTENT, "");
  const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
  const text = (t: string) => t.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  let out = "", last = 0, m: RegExpExecArray | null;
  while ((m = TAG.exec(src))) {
    out += text(src.slice(last, m.index)); last = TAG.lastIndex;
    const name = m[2].toLowerCase();
    if (!ALLOWED_TAGS.has(name)) continue;
    if (m[1]) { if (!VOID_TAGS.has(name)) out += `</${name}>`; continue; }
    const allowed = ATTRS[name] ?? [];
    const kept: string[] = [];
    const AT = /([^\s"'<>\/=]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;
    let a: RegExpExecArray | null;
    while ((a = AT.exec(m[3]))) {
      const k = a[1].toLowerCase(); if (!allowed.includes(k) || a[2] === undefined) continue;
      let v = a[2]; if (/^["']/.test(v)) v = v.slice(1, -1);
      let val: string | null = null;
      if (k === "href") val = safeUrl(v, false);
      else if (k === "src") val = safeUrl(v, true);
      else if (k === "style") val = safeStyle(v);
      else if (k === "width" || k === "height" || k === "colspan" || k === "rowspan") val = NUM.test(v.trim()) ? v.trim() : null;
      else if (k === "align") val = /^(left|right|center|justify)$/i.test(v.trim()) ? v.trim().toLowerCase() : null;
      else if (k === "color") val = /^(#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([\d\s,.%]+\))$/i.test(v.trim()) ? v.trim() : null;
      else if (k === "size") val = /^[+-]?\d$/.test(v.trim()) ? v.trim() : null;
      else val = decodeEntities(v).slice(0, 200).replace(/[\u0000-\u001f]/g, "");
      if (val != null) kept.push(`${k}="${attrEsc(val)}"`);
    }
    if (name === "a" && kept.some((x) => x.startsWith("href="))) kept.push('target="_blank"', 'rel="noopener noreferrer nofollow"');
    out += `<${name}${kept.length ? " " + kept.join(" ") : ""}>`;
  }
  return out + text(src.slice(last));
}

/** Versão formatada: troca as variáveis (escapando o valor) e limpa o HTML. */
export function renderHtml(html: string, vars: TemplateVars): string {
  const filled = html.replace(/\{(\w+)(?:\|([^}]*))?\}/g, (whole, key: string, fallback?: string) => {
    if (!(TEMPLATE_VARIABLES as readonly string[]).includes(key)) return whole;
    const v = vars[key as keyof TemplateVars]?.trim();
    return esc(v ? v : (fallback ?? ""));
  });
  return sanitizeHtml(filled);
}

/** Texto simples a partir do HTML (para o e-mail em texto e para o campo `body`). */
export function htmlToText(html: string): string {
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\/\s*(p|div|li|h[1-3]|blockquote|tr)\s*>/gi, "\n")
    .replace(/<img[^>]*>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n").trim();
}

export function mailtoLink(to: string, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export const DEFAULT_TEMPLATE = {
  name: "Primeiro contato",
  subject: "{empresa}, uma conversa rápida?",
  html: "<p>Olá, {contato|tudo bem}!</p><p>Meu nome é <b>{meu_nome}</b>. Estou entrando em contato com a <b>{empresa}</b> para apresentar nossas soluções.</p><p>Podemos conversar rapidamente esta semana?</p><p>Abraço,<br>{meu_nome}</p>",
  body: "Olá, {contato|tudo bem}!\n\nMeu nome é {meu_nome}. Estou entrando em contato com a {empresa} para apresentar nossas soluções.\n\nPodemos conversar rapidamente esta semana?\n\nAbraço,\n{meu_nome}",
};
