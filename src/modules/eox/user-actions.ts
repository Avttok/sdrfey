"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, users } from "@/db";
import { logAudit } from "@/modules/audit/log";
import { getCurrentUser, requireAdmin } from "@/modules/auth/guard";
import type { ActionResult } from "@/modules/leads/actions";
import { eoxDescribe, eoxListTypes, eoxLogin } from "./client";
import { loadEox } from "./sync";
import { encryptKey } from "./user-key";

const fail = (message: string): ActionResult => ({ ok: false, message });

/** Guarda o login e a chave de acesso da EOX de quem está logado, depois de conferir que a EOX aceita. */
export async function saveMyEoxKeyAction(username: string, accessKey: string): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return fail("Entre de novo.");
  const u = username.trim().slice(0, 80), key = accessKey.trim().slice(0, 80);
  if (!u || !key) return fail("Preencha o usuário e a chave de acesso da EOX.");
  const cfg = await loadEox();
  if (!cfg.baseUrl) return fail("O endereço da EOX ainda não foi configurado pelo Adm.");
  try { await eoxLogin({ ...cfg, username: u, accessKey: key }); }
  catch (e) { return fail(`A EOX não aceitou esse usuário e chave${e instanceof Error && e.message ? ` (${e.message})` : ""}.`); }
  await db.update(users).set({ eoxUsername: u, eoxKeyEnc: encryptKey(key) }).where(eq(users.id, me.id));
  await logAudit(db, { userId: me.id, entity: "user", action: "guardou o próprio acesso à EOX", field: me.name, newValue: u });
  revalidatePath("/conta");
  return { ok: true, message: "A EOX aceitou. Acesso guardado." };
}

export async function clearMyEoxKeyAction(): Promise<ActionResult> {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return fail("Entre de novo.");
  await db.update(users).set({ eoxUsername: null, eoxKeyEnc: null }).where(eq(users.id, me.id));
  await logAudit(db, { userId: me.id, entity: "user", action: "removeu o próprio acesso à EOX", field: me.name, newValue: "removido" });
  revalidatePath("/conta");
  return { ok: true, message: "Acesso removido." };
}

export type AtendimentosCheck = { ok: boolean; message: string; modules?: string[]; module?: string; fields?: { name: string; label: string; type: string; mandatory: boolean; refersTo: string[] }[] };

/** Só o Adm: a conta da API enxerga o módulo Atendimentos? Quais campos ele pede? (descobre se dá para salvar o Atendimento sem sessão de navegador). */
export async function checkAtendimentosAction(): Promise<AtendimentosCheck> {
  await requireAdmin();
  const cfg = await loadEox();
  if (!cfg.baseUrl || !cfg.username || !cfg.accessKey) return { ok: false, message: "Configure o endereço, o usuário e a chave da EOX antes." };
  try {
    const s = await eoxLogin(cfg);
    const types = await eoxListTypes(s);
    const mod = types.find((t) => /^atendimentos?$/i.test(t)) ?? types.find((t) => /atend/i.test(t));
    const related = types.filter((t) => /atend|chamad|ligac|ligaç|telefon|qualif/i.test(t));
    if (!mod) return { ok: false, message: "A API não lista nenhum módulo de Atendimentos para esta conta. Então não dá para salvar o Atendimento por ela (só pelo navegador).", modules: related.length ? related : types.slice(0, 60) };
    const fields = (await eoxDescribe(s, mod)).map((f) => ({ name: f.name, label: f.label, type: f.type, mandatory: !!f.mandatory, refersTo: f.refersTo }));
    return { ok: true, message: `A API enxerga o módulo "${mod}" (${fields.length} campos). Falta confirmar se ela deixa CRIAR registros nele.`, module: mod, modules: related, fields };
  } catch (e) { return { ok: false, message: `A EOX não respondeu: ${e instanceof Error ? e.message : "erro"}.` }; }
}
