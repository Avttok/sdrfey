import { and, desc, eq, gte, inArray, like, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { auditLog, callLog, db, phoneKeys, phoneLive, phoneLogs, phoneQualifications, users } from "@/db";
import { getCurrentUser } from "@/modules/auth/guard";
import { EOX_KEY, parseEox } from "@/modules/eox/config";
import { settingValue } from "@/modules/settings/get";

export const dynamic = "force-dynamic";

/**
 * Diagnóstico de ligações/qualificação para mandar ao suporte: ligações (com o id da chamada), tentativas de qualificação, passos do
 * discador anotados no Registro, estado do app e os registros que o app mandou. SÓ O ADM baixa (403 para os demais); `?user=all` ou `?user=<id>`.
 * Nunca sai senha, chave do app nem chave da EOX (só se existem). `?horas=` (1 a 72, padrão 12).
 */
export async function GET(req: Request) {
  const me = await getCurrentUser();
  if (!me || me.mustChangePassword) return NextResponse.json({ ok: false }, { status: 401 });
  if (!me.isAdmin) return NextResponse.json({ ok: false, message: "Só o administrador baixa relatórios." }, { status: 403 });
  const q = new URL(req.url).searchParams;
  const horas = Math.min(72, Math.max(1, Number(q.get("horas")) || 12));
  const since = new Date(Date.now() - horas * 3_600_000);
  const want = q.get("user");
  const ids: number[] | null = me.isAdmin && want === "all" ? null : [me.isAdmin && want && /^\d+$/.test(want) ? Number(want) : me.id];

  const [people, eox] = await Promise.all([
    db.select({ id: users.id, name: users.name, agentId: users.vocallAgentId, ramal: users.vocallRamal, eoxUser: users.eoxUsername, hasEoxKey: users.eoxKeyEnc }).from(users).where(ids ? inArray(users.id, ids) : undefined),
    settingValue(EOX_KEY).then(parseEox),
  ]);
  const calls = await db.select().from(callLog).where(and(gte(callLog.startedAt, since), ids ? inArray(callLog.userId, ids) : undefined)).orderBy(desc(callLog.startedMs)).limit(300);
  const quals = await db.select().from(phoneQualifications).where(and(gte(phoneQualifications.createdAt, since), ids ? inArray(phoneQualifications.userId, ids) : undefined)).orderBy(desc(phoneQualifications.id)).limit(300);
  const trace = await db
    .select({ at: auditLog.at, userId: auditLog.userId, action: auditLog.action, detail: auditLog.newValue })
    .from(auditLog)
    .where(and(gte(auditLog.at, since), ids ? inArray(auditLog.userId, ids) : undefined, or(like(auditLog.action, "discador:%"), like(auditLog.action, "VocallPhone:%"))))
    .orderBy(desc(auditLog.id))
    .limit(2500);
  const appLogs = await db.select().from(phoneLogs).where(and(gte(phoneLogs.atMs, since.getTime()), ids ? inArray(phoneLogs.userId, ids) : undefined)).orderBy(desc(phoneLogs.atMs), desc(phoneLogs.id)).limit(30000);
  const live = await db.select().from(phoneLive).where(ids ? inArray(phoneLive.userId, ids) : undefined);
  const keys = await db.select({ userId: phoneKeys.userId, label: phoneKeys.label, lastUsedAt: phoneKeys.lastUsedAt, lastBuild: phoneKeys.lastBuild, lastVersion: phoneKeys.lastVersion, lastInfo: phoneKeys.lastInfo, revokedAt: phoneKeys.revokedAt }).from(phoneKeys).where(ids ? inArray(phoneKeys.userId, ids) : undefined);

  const body = {
    geradoEm: new Date().toISOString(),
    janelaHoras: horas,
    observacao: "Sem senhas nem chaves (trocadas por [oculto]). 'registroDoApp' = tudo o que o app VocallPhone enviou (últimos 30 mil registros). Horários em UTC (o Brasil está 3 h atrás). 'navegador' é preenchido pelo botão de exportar, com os passos guardados neste navegador.",
    escopo: ids ? ids : "todos",
    eox: { ligada: eox.on, qualificarPelaApi: eox.qualifyApi, formularioNoSistema: eox.qualifyForm, botaoNaoAtendeu: eox.noAnswerBtn, regrasDoResultado: eox.qualifyRules },
    pessoas: people.map((p) => ({ id: p.id, nome: p.name, agente: p.agentId, ramal: p.ramal, eoxUsuario: p.eoxUser, temChaveEox: !!p.hasEoxKey })),
    ligacoes: calls.map((c) => ({ id: c.id, userId: c.userId, leadId: c.leadId, telefone: c.target, inicio: c.startedAt, fim: c.endedAt, atendida: c.answered, tocouSeg: c.ringSec, falouSeg: c.talkSec, causa: c.endCause, sourceuuid: c.sourceUuid, qualificadaEm: c.qualifiedAt })),
    qualificacoes: quals.map((x) => ({ id: x.id, userId: x.userId, telefone: x.target, cadastro: x.record, via: x.via, status: x.status, tentativas: x.attempts, erro: x.error, criada: x.createdAt, atualizada: x.updatedAt, pedido: x.payload })),
    appAoVivo: live.map((l) => ({ userId: l.userId, estado: l.data, atualizadoEm: l.updatedAt })),
    computadores: keys.map((k) => ({ userId: k.userId, nome: k.label, ultimoUso: k.lastUsedAt, build: k.lastBuild, versao: k.lastVersion, info: k.lastInfo, revogada: !!k.revokedAt })),
    registroDoApp: appLogs.reverse().map((l) => ({ em: new Date(l.atMs).toISOString(), userId: l.userId, build: l.build, sessao: l.session, janela: l.win, tipo: l.kind, texto: l.msg })),
    registroDoDiscador: trace.reverse().map((t) => ({ em: t.at, userId: t.userId, passo: t.action.replace(/^discador: /, ""), detalhe: t.detail })),
  };
  return new NextResponse(JSON.stringify(body, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}
