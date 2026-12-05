import { NextResponse } from "next/server";
import { lt, sql } from "drizzle-orm";
import { db, phoneLogs } from "@/db";
import { authPhone } from "@/modules/phone/keys";

export const dynamic = "force-dynamic";

const KEEP_DAYS = 14;
const MAX_LINES = 400; // por envio
const MAX_MSG = 6000; // por linha
let lastClean = 0;

/** Tira de dentro do texto o que não pode ficar guardado no servidor: senhas, chaves do app e tokens. */
function scrub(s: string): string {
  return s
    .replace(/vp_[0-9a-f]{48}/gi, "vp_[chave]")
    .replace(/((?:senha_ramal|senha|password|passwd|pass|secret|token)(?:\\?["']?)\s*[:=]\s*(?:\\?["'])?)([^\s,"'\\}&]+)/gi, "$1[oculto]")
    .replace(/(Bearer\s+)[\w.\-]+/gi, "$1[oculto]");
}

type Line = { t?: unknown; k?: unknown; w?: unknown; m?: unknown };

/**
 * O app VocallPhone manda aqui, em lotes, TODOS os seus registros (rede, WebSocket, IPC, erros, cliques, passos da qualificação).
 * Só o Adm baixa (Admin → Ligações → diagnóstico). Senhas e chaves são trocadas por "[oculto]" antes de gravar.
 */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { build?: unknown; session?: unknown; lines?: unknown } | null;
  const lines = Array.isArray(b?.lines) ? (b!.lines as Line[]).slice(0, MAX_LINES) : [];
  if (!lines.length) return NextResponse.json({ ok: true, saved: 0 });
  const build = Number.isFinite(Number(b?.build)) ? Number(b?.build) : null;
  const session = typeof b?.session === "string" ? b.session.slice(0, 40) : null;
  const rows = lines.map((l) => {
    const at = Number(l.t);
    return {
      userId: a.userId, keyId: a.keyId, build, session,
      atMs: Number.isFinite(at) && at > 1_500_000_000_000 ? at : Date.now(),
      win: typeof l.w === "string" ? l.w.slice(0, 24) : null,
      kind: String(l.k ?? "log").slice(0, 24),
      msg: scrub(typeof l.m === "string" ? l.m : JSON.stringify(l.m ?? "")).slice(0, MAX_MSG),
    };
  });
  await db.insert(phoneLogs).values(rows);
  if (Date.now() - lastClean > 3_600_000) {
    lastClean = Date.now();
    await db.delete(phoneLogs).where(lt(phoneLogs.receivedAt, sql`now() - interval '${sql.raw(String(KEEP_DAYS))} days'`));
  }
  return NextResponse.json({ ok: true, saved: rows.length });
}
