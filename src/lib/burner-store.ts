"use client";

import { useSyncExternalStore } from "react";
import type { BurnTally } from "@/lib/burn-handoff";

export type BurnerArea = "sdr" | "vendas";
/** O que as telas (Dial Burner, discador flutuante) precisam saber da rodada que roda em segundo plano. */
export type BurnerView = {
  running: boolean; area: BurnerArea | null; expanded: boolean; leadName: string | null; phoneLabel: string | null; phase: string;
  tally: BurnTally; auto: boolean; areas: { sdr: boolean; vendas: boolean }; configured: boolean;
};
export type BurnerApi = { start: (area: BurnerArea, opts?: { expanded?: boolean }) => void; stop: () => void; setExpanded: (v: boolean) => void; setAuto: (v: boolean) => void };

const ZERO: BurnTally = { leads: 0, calls: 0, bites: 0, none: 0, voicemail: 0, ura: 0, wrong: 0 };
const EMPTY: BurnerView = { running: false, area: null, expanded: false, leadName: null, phoneLabel: null, phase: "loading", tally: ZERO, auto: true, areas: { sdr: false, vendas: false }, configured: false };
const NOOP: BurnerApi = { start: () => {}, stop: () => {}, setExpanded: () => {}, setAuto: () => {} };

let view = EMPTY;
let sig = JSON.stringify(EMPTY);
let api = NOOP;
const subs = new Set<() => void>();

/** O motor (BurnerEngine) publica o estado e os comandos aqui; só publica quando algo mudou. */
export function publishBurner(v: BurnerView, a: BurnerApi): void {
  api = a;
  const s = JSON.stringify(v);
  if (s === sig) return;
  sig = s; view = v; subs.forEach((f) => f());
}
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useBurner = (): { view: BurnerView; api: BurnerApi } => ({ view: useSyncExternalStore(subscribe, () => view, () => EMPTY), api });
export const burnerZero = ZERO;
