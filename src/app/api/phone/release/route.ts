import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, phoneReleaseChunks, phoneReleases } from "@/db";
import { logAudit } from "@/modules/audit/log";
import { getCurrentUser } from "@/modules/auth/guard";
import { CHUNK, MAX_SIZE, verifyRelease } from "@/modules/phone/releases";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const no = (status: number, message: string) => NextResponse.json({ ok: false, message }, { status });

/** Envio do app.asar pelo Adm, em pedaços (init → chunk… → done). Só Adm logado. */
export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me?.isAdmin) return no(403, "Só o Adm publica o app.");
  const url = new URL(req.url), step = url.searchParams.get("step");
  if (step === "init") {
    const b = (await req.json().catch(() => ({}))) as { build?: unknown; sha256?: unknown; size?: unknown; notes?: unknown };
    const build = Number(b.build), size = Number(b.size), sha = String(b.sha256 ?? "");
    if (!Number.isInteger(build) || build < 1 || build > 999999) return no(400, "Build inválida.");
    if (!Number.isInteger(size) || size < 1000 || size > MAX_SIZE) return no(400, "Tamanho inválido.");
    if (!/^[0-9a-f]{64}$/.test(sha)) return no(400, "Hash inválido.");
    const [old] = await db.select().from(phoneReleases).where(eq(phoneReleases.build, build));
    if (old?.ready) return no(409, `A build ${build} já está publicada. Use um número maior.`);
    if (old) await db.delete(phoneReleases).where(eq(phoneReleases.id, old.id));
    const [row] = await db.insert(phoneReleases).values({ build, sha256: sha, size, notes: typeof b.notes === "string" ? b.notes.slice(0, 300) : null, createdBy: me.id }).returning({ id: phoneReleases.id });
    return NextResponse.json({ ok: true, id: row.id, chunk: CHUNK });
  }
  const id = Number(url.searchParams.get("id"));
  const [rel] = Number.isInteger(id) ? await db.select().from(phoneReleases).where(eq(phoneReleases.id, id)) : [];
  if (!rel || rel.ready) return no(404, "Envio não encontrado.");
  if (step === "chunk") {
    const idx = Number(url.searchParams.get("idx"));
    const data = Buffer.from(await req.arrayBuffer());
    if (!Number.isInteger(idx) || idx < 0 || idx > 100 || data.length < 1 || data.length > CHUNK + 1024) return no(400, "Pedaço inválido.");
    await db.insert(phoneReleaseChunks).values({ releaseId: id, idx, data }).onConflictDoUpdate({ target: [phoneReleaseChunks.releaseId, phoneReleaseChunks.idx], set: { data } });
    return NextResponse.json({ ok: true });
  }
  if (step === "done") {
    if (!(await verifyRelease(id, rel.size, rel.sha256))) { await db.delete(phoneReleases).where(eq(phoneReleases.id, id)); return no(422, "O arquivo chegou incompleto ou alterado. Envie de novo."); }
    await db.update(phoneReleases).set({ ready: true }).where(and(eq(phoneReleases.id, id)));
    await logAudit(db, { userId: me.id, entity: "setting", action: "publicou uma versão do app VocallPhone", field: `build ${rel.build}`, newValue: rel.sha256.slice(0, 12) });
    return NextResponse.json({ ok: true, build: rel.build });
  }
  return no(400, "Passo inválido.");
}
