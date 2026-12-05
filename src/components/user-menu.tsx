"use client";

import { BannerRain } from "@/components/banner-rain";
import { bannerStyle } from "@/config/banners";
import { AvatarGlyph } from "@/components/avatar-glyph";
import { Check, LogOut, Palette, Pin, Plus, Settings2, Trophy } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ActivityIcon } from "@/components/activity-icon";
import { RoleBadge } from "@/components/role-badge";
import { ThemeTile } from "@/components/theme-toggle";
import { ROLES, type Role } from "@/config/roles";
import { describePath } from "@/config/activity";
import { CHOOSABLE_ACCENTS, QUICK_ACCENTS, swatchBg } from "@/config/theme";
import { logoutAction } from "@/modules/auth/actions";
import { setAccentAction } from "@/modules/users/actions";
import { myActivityAction } from "@/modules/users/presence";
import { useMyEgg } from "@/components/person-bubble";
import { EggBadge } from "@/components/egg-badge";
import { badgesSummaryAction } from "@/modules/achievements/actions";
import { ACHIEVEMENT_BY_KEY } from "@/config/achievements";
import { SubmitButton } from "./submit-button";
import { GoldFxToggle } from "./gold-fx-toggle";
import { GoldSim } from "./gold-sim";

/** Foto (iniciais) da pessoa e as tags de cargo. Ao clicar abre o menu da conta. */
export function UserMenu({ banner, avatar, name, username, hex, onHex, accentKey, roles, isAdmin = false, side = false, flip = false, collapsed = false }: { flip?: boolean; isAdmin?: boolean; banner?: string | null; avatar?: string | null; accentKey?: string; name: string; username: string; hex: string; onHex: string; roles: Role[]; side?: boolean; collapsed?: boolean }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const [live, setLive] = useState<string | null>(null);
  const [badges, setBadges] = useState<{ earned: number; total: number; top: { key: string; name: string }[] } | null>(null);
  useEffect(() => { if (open && !badges) void badgesSummaryAction().then(setBadges).catch(() => {}); }, [open, badges]);
  useEffect(() => {
    if (!open) return;
    let off = false;
    const load = () => void myActivityAction().then((a) => { if (!off) setLive(a); }).catch(() => {});
    load();
    const t = setInterval(load, 15_000);
    return () => { off = true; clearInterval(t); };
  }, [open]);
  const activity = (live && !live.startsWith("Ausente") ? live : null) ?? describePath(path).text;
  const box = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = box.current?.getBoundingClientRect(); if (!r) return;
      const W = 320, m = 8;
      if (side && flip) {
        // barra à direita: a janela abre para a ESQUERDA da barra e nunca passa da borda
        setPos(collapsed ? { right: Math.max(m, window.innerWidth - r.left + m), bottom: Math.max(m, window.innerHeight - r.bottom), maxHeight: Math.max(240, r.bottom - m) } : { right: Math.max(m, window.innerWidth - r.right), bottom: window.innerHeight - r.top + m, maxHeight: Math.max(240, r.top - 2 * m) });
      } else if (side) {
        const left = collapsed ? r.right + m : Math.min(Math.max(m, r.left), window.innerWidth - W - m);
        setPos(collapsed ? { left, bottom: Math.max(m, window.innerHeight - r.bottom), maxHeight: Math.max(240, r.bottom - m) } : { left, bottom: window.innerHeight - r.top + m, maxHeight: Math.max(240, r.top - 2 * m) });
      } else setPos({ right: Math.max(m, window.innerWidth - r.right), top: r.bottom + m, maxHeight: Math.max(240, window.innerHeight - r.bottom - 2 * m) });
    };
    place();
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, side, flip, collapsed]);
  useEffect(() => {
    if (!open) return;
    const click = (e: MouseEvent) => { const t = e.target as Node; if (!box.current?.contains(t) && !menu.current?.contains(t)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", click);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", click); document.removeEventListener("keydown", key); };
  }, [open]);
  const egg = useMyEgg();
  const initials = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const sorted = ROLES.filter((r) => roles.includes(r));
  const h = new Date().getHours();
  const greeting = h < 5 ? "Boa madrugada" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  const avatarEl = (size: string) => (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-bold shadow-sm ring-2 ring-white/40 ${size}`} style={{ backgroundImage: `linear-gradient(135deg, color-mix(in oklab, ${hex} 78%, white), ${hex} 50%, color-mix(in oklab, ${hex} 78%, black))`, color: onHex }}><AvatarGlyph avatar={avatar} initials={initials} /></span>
  );
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label={`Menu de ${name}`} title={collapsed ? name : undefined}
        className={side ? `flex w-full items-center rounded-xl py-2 text-left transition hover:bg-sunk ${collapsed ? "justify-center px-0" : "gap-3 px-2"}` : "rounded-full transition hover:scale-105 aria-expanded:ring-2 aria-expanded:ring-accent aria-expanded:ring-offset-2 aria-expanded:ring-offset-panel"}>
        {avatarEl("size-10 text-sm")}
        {side && !collapsed && <span className="flex min-w-0 flex-1 flex-wrap gap-1">{sorted.map((r) => <RoleBadge key={r} role={r} />)}</span>}
      </button>
      {open && mounted && createPortal(
        <div ref={menu} role="menu" style={pos} className="pop-in menu-stagger fixed z-[80] w-80 overflow-y-auto overscroll-contain rounded-3xl card-edge card-surface shadow-[0_30px_80px_-20px_rgb(0_0_0/0.5)]">
          <div className="aurora relative overflow-hidden bg-grad px-5 pb-5 pt-6 text-on-accent" style={bannerStyle(banner)}>
            <BannerRain avatar={avatar} roles={roles} count={20} /><span aria-hidden className="aurora-blob a" /><span aria-hidden className="aurora-blob b" /><span aria-hidden className="aurora-blob c" />
            <div className="relative flex items-center gap-4">
              <span className="avatar-ring relative grid size-[4.75rem] shrink-0 place-items-center rounded-full p-[3px]">
                <span className="grid size-full place-items-center rounded-full bg-black/30 text-2xl font-bold backdrop-blur-sm"><AvatarGlyph avatar={avatar} initials={initials} size={34} /></span>
                <span aria-hidden title="Online" className="absolute bottom-0.5 right-0.5 size-4 rounded-full border-2 border-white bg-ok shadow"><span className="absolute inset-0 animate-ping rounded-full bg-ok/70" /></span>
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium opacity-80">{greeting}</p>
                <p className="display truncate text-xl leading-tight">{name.split(" ")[0]}</p>
                <p className="truncate text-xs opacity-75">@{username}</p>
              </div>
            </div>
            <p className="relative mt-4 flex items-center gap-2 rounded-xl bg-black/25 px-3 py-2 text-xs font-medium backdrop-blur-sm" title={activity}>
              <ActivityIcon text={activity} size={14} className="shrink-0" /><span className="min-w-0 flex-1 truncate">{activity}</span><span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-ok" />
            </p>
            <div className="relative mt-3 flex flex-wrap gap-1.5">{sorted.map((r) => <RoleBadge key={r} role={r} />)}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 p-3">
            <Link role="menuitem" href="/conta" onClick={() => setOpen(false)} className="menu-tile group flex flex-col gap-2 rounded-2xl bg-sunk p-3 text-sm font-semibold transition hover:-translate-y-0.5 hover:shadow-md">
              <span className="grid size-9 place-items-center rounded-xl bg-grad text-on-accent shadow-sm"><Settings2 size={17} aria-hidden className="transition-transform duration-500 group-hover:rotate-180" /></span>
              <span>Minha conta<span className="block text-xs font-normal text-muted">Senha, barra e fonte</span></span>
            </Link>
            <ThemeTile />
          </div>
          {egg && <Link role="menuitem" href="/ee-board" onClick={() => setOpen(false)} className="egg-card mx-3 mb-3 flex w-[calc(100%-1.5rem)] items-center gap-3 rounded-2xl border border-amber-400/60 px-3 py-2.5 text-left"><EggBadge size={34} /><span className="min-w-0 flex-1 text-sm font-bold">Douradovo<span className="block text-xs font-normal text-muted">Mural “Estive aqui” · cole seu post-it</span></span><Pin size={16} aria-hidden className="shrink-0 text-amber-500" /></Link>}
          <Link role="menuitem" href="/conquistas" onClick={() => setOpen(false)} className="menu-tile group mx-3 mb-3 flex items-center gap-3 rounded-2xl bg-sunk p-3 transition hover:-translate-y-0.5 hover:shadow-md">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-grad text-on-accent shadow-sm"><Trophy size={17} aria-hidden className="transition-transform duration-300 group-hover:-rotate-12 group-hover:scale-110" /></span>
            <span className="min-w-0 flex-1 text-sm font-semibold">Conquistas<span className="block text-xs font-normal text-muted">{badges ? `${badges.earned} de ${badges.total}` : "Suas medalhas"}</span></span>
            <span className="flex -space-x-1.5">{(badges?.top ?? []).slice(0, 4).map((b) => { const a = ACHIEVEMENT_BY_KEY.get(b.key); if (!a) return null; const I = a.icon; return <span key={b.key} title={b.name} className="grid size-7 place-items-center rounded-full border-2 border-sunk text-white" style={{ background: a.color }}><I size={13} aria-hidden /></span>; })}</span>
          </Link>
          <GoldFxToggle />
          {isAdmin && <GoldSim />}
          <form action={setAccentAction} className="px-4 pb-3">
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Palette size={14} aria-hidden /> Cor do tema<span className="ml-auto text-xs font-normal text-muted">{CHOOSABLE_ACCENTS.find((a) => a.key === accentKey)?.label ?? "Padrão"}</span></p>
            <div className="grid grid-cols-7 gap-2">
              {(() => { const keys = QUICK_ACCENTS.slice(0, 6); if (accentKey && !keys.includes(accentKey) && CHOOSABLE_ACCENTS.some((a) => a.key === accentKey)) keys[5] = accentKey; return keys.map((k) => CHOOSABLE_ACCENTS.find((a) => a.key === k)!); })().map((a) => { const on = a.key === accentKey; return (
                <button key={a.key} type="submit" name="accent" value={a.key} title={a.label} aria-label={a.label} aria-pressed={on} className="swatch grid aspect-square place-items-center rounded-full text-white shadow-sm ring-offset-2 ring-offset-panel transition duration-200 hover:z-10 hover:scale-125 aria-pressed:ring-2 aria-pressed:ring-ink" style={{ background: swatchBg(a) }}>{on && <Check size={13} aria-hidden />}</button>
              ); })}
              <Link href="/conta" onClick={() => setOpen(false)} title="Mais cores" aria-label="Mais cores" className="grid aspect-square place-items-center rounded-full border border-dashed border-line bg-sunk text-muted transition duration-200 hover:scale-110 hover:text-ink"><Plus size={14} aria-hidden /></Link>
            </div>
          </form>
          <form action={logoutAction} className="sticky bottom-0 z-10 border-t border-line bg-panel p-2"><SubmitButton className="logout-btn group !w-full !bg-none !bg-transparent !text-danger hover:!bg-danger/10"><LogOut size={16} aria-hidden className="transition-transform duration-300 group-hover:translate-x-1" /> Sair da conta</SubmitButton></form>
        </div>,
        document.body,
      )}
    </div>
  );
}
