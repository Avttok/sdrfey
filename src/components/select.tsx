"use client";

import { Check, ChevronDown } from "lucide-react";
import { Children, Fragment, isValidElement, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from "react";
import { Floating } from "@/components/floating";
import { menuItemCls, menuPanelCls } from "@/components/ui";

type Opt = { value: string; label: string; disabled: boolean; group: string | null };

const textOf = (n: ReactNode): string => {
  if (n === null || n === undefined || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textOf).join("");
  if (isValidElement(n)) return textOf((n.props as { children?: ReactNode }).children);
  return "";
};

/** Lê os <option> e <optgroup> (inclusive dentro de fragmentos, listas e condicionais) como uma lista plana. */
function collect(children: ReactNode, group: string | null = null, out: Opt[] = []): Opt[] {
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    const el = c as ReactElement<{ value?: string | number; label?: string; disabled?: boolean; children?: ReactNode }>;
    if (el.type === Fragment) collect(el.props.children, group, out);
    else if (el.type === "optgroup") collect(el.props.children, el.props.label ?? "", out);
    else if (el.type === "option") {
      const label = textOf(el.props.children);
      out.push({ value: el.props.value === undefined ? label : String(el.props.value), label, disabled: !!el.props.disabled, group });
    }
  });
  return out;
}

export type SelectChange = { target: { value: string; name: string }; currentTarget: { value: string; name: string } };

/**
 * Lista suspensa do sistema: no lugar do select do navegador. Mesmos parâmetros e mesmos <option>/<optgroup>
 * (value, defaultValue, onChange(e) com e.target.value, name, disabled, className…), mas o menu abre no mesmo cartão de vidro
 * dos outros menus (portal: nada corta nem prende), com a opção atual marcada e navegação por teclado.
 */
export function Select({ children, value, defaultValue, onChange, name, disabled, className = "", style, id, title, autoFocus, ...aria }: {
  children?: ReactNode; value?: string | number; defaultValue?: string | number; onChange?: (e: SelectChange) => void; name?: string; disabled?: boolean; className?: string; style?: CSSProperties; id?: string; title?: string; autoFocus?: boolean;
  "aria-label"?: string; "aria-labelledby"?: string; "aria-invalid"?: boolean; "aria-describedby"?: string;
}) {
  const opts = useMemo(() => collect(children), [children]);
  const [inner, setInner] = useState(String(defaultValue ?? ""));
  const cur = value !== undefined ? String(value) : inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const btn = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const uid = useId();
  const sel = opts.findIndex((o) => o.value === cur);
  const shown = sel >= 0 ? opts[sel] : opts.length && cur === "" ? null : null;

  useEffect(() => { if (open) list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [open, active]);
  useEffect(() => { if (autoFocus) btn.current?.focus(); }, [autoFocus]);

  const emit = (v: string) => {
    const t = { name: name ?? "", get value() { return v; }, set value(x: string) { setInner(String(x)); } };
    setInner(v);
    onChange?.({ target: t, currentTarget: t });
  };
  const pick = (i: number) => { const o = opts[i]; if (!o || o.disabled) return; setOpen(false); btn.current?.focus(); if (o.value !== cur) emit(o.value); };
  const move = (from: number, dir: 1 | -1) => { let i = from; for (let n = 0; n < opts.length; n++) { i = (i + dir + opts.length) % opts.length; if (!opts[i].disabled) return i; } return from; };
  const openMenu = () => { if (disabled || !opts.length) return; setActive(sel >= 0 ? sel : move(-1, 1)); setOpen(true); };
  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) { if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); openMenu(); } return; }
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => move(a, 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => move(a, -1)); }
    else if (e.key === "Home") { e.preventDefault(); setActive(move(-1, 1)); }
    else if (e.key === "End") { e.preventDefault(); setActive(move(0, -1)); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(active); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key.length === 1 && /\S/.test(e.key)) { const k = e.key.toLocaleLowerCase("pt-BR"); const from = opts.findIndex((o, i) => i > active && !o.disabled && o.label.toLocaleLowerCase("pt-BR").startsWith(k)); const i = from >= 0 ? from : opts.findIndex((o) => !o.disabled && o.label.toLocaleLowerCase("pt-BR").startsWith(k)); if (i >= 0) setActive(i); }
  };

  let lastGroup: string | null = null;
  return (
    <>
      <button ref={btn} type="button" id={id} title={title} disabled={disabled} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${uid}-list` : undefined} {...aria}
        onClick={() => (open ? setOpen(false) : openMenu())} onKeyDown={onKey} style={style}
        className={`${className} flex cursor-pointer items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60`}>
        <span className={`min-w-0 flex-1 truncate ${shown ? "" : "text-muted"}`}>{shown ? shown.label : " "}</span>
        <ChevronDown size={16} aria-hidden className={`shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      {name !== undefined && <input type="hidden" name={name} value={cur} />}
      <Floating anchor={btn} open={open} onClose={() => setOpen(false)} matchWidth className={`${menuPanelCls} min-w-[11rem]`}>
        <div ref={list} id={`${uid}-list`} role="listbox" aria-label={aria["aria-label"]}>
          {opts.map((o, i) => {
            const head = o.group && o.group !== lastGroup ? <p key={`g-${i}`} role="presentation" className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wide text-muted">{o.group}</p> : null;
            lastGroup = o.group;
            return (
              <Fragment key={`${o.value}-${i}`}>
                {head}
                <button type="button" role="option" data-i={i} aria-selected={i === sel} disabled={o.disabled} tabIndex={-1} onMouseEnter={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(i)}
                  className={`${menuItemCls} ${i === active ? "bg-accent/10" : ""} ${i === sel ? "font-semibold text-accent" : ""} disabled:cursor-not-allowed disabled:opacity-45`}>
                  <span className="min-w-0 flex-1 whitespace-normal break-words">{o.label || " "}</span>
                  {i === sel && <Check size={15} aria-hidden className="shrink-0" />}
                </button>
              </Fragment>
            );
          })}
        </div>
      </Floating>
    </>
  );
}
