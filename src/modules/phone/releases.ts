import "server-only";
import { createHash } from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { db, phoneReleaseChunks, phoneReleases } from "@/db";

export const CHUNK = 3_000_000;
export const MAX_SIZE = 80_000_000;

/** Versão que os apps devem baixar: a mais nova que está ativa e completa. */
export async function latestRelease() {
  const [r] = await db.select().from(phoneReleases).where(and(eq(phoneReleases.active, true), eq(phoneReleases.ready, true))).orderBy(desc(phoneReleases.build)).limit(1);
  return r ?? null;
}

export async function releaseByBuild(build: number) {
  const [r] = await db.select().from(phoneReleases).where(and(eq(phoneReleases.build, build), eq(phoneReleases.ready, true), eq(phoneReleases.active, true)));
  return r ?? null;
}

/** Arquivo em pedaços, um de cada vez (a Vercel limita a resposta comum a 4,5 MB; em fluxo não há esse limite). */
export function streamRelease(releaseId: number): ReadableStream<Uint8Array> {
  let idx = 0;
  return new ReadableStream<Uint8Array>({
    async pull(ctl) {
      const [c] = await db.select({ data: phoneReleaseChunks.data }).from(phoneReleaseChunks).where(and(eq(phoneReleaseChunks.releaseId, releaseId), eq(phoneReleaseChunks.idx, idx++)));
      if (!c) { ctl.close(); return; }
      ctl.enqueue(new Uint8Array(c.data));
    },
  });
}

/** Confere os pedaços na ordem: tamanho e sha256 têm de bater com o que foi anunciado. */
export async function verifyRelease(releaseId: number, size: number, sha256: string): Promise<boolean> {
  const h = createHash("sha256");
  let total = 0;
  const rows = await db.select({ idx: phoneReleaseChunks.idx }).from(phoneReleaseChunks).where(eq(phoneReleaseChunks.releaseId, releaseId)).orderBy(asc(phoneReleaseChunks.idx));
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].idx !== i) return false;
    const [c] = await db.select({ data: phoneReleaseChunks.data }).from(phoneReleaseChunks).where(and(eq(phoneReleaseChunks.releaseId, releaseId), eq(phoneReleaseChunks.idx, i)));
    h.update(c.data); total += c.data.length;
  }
  return total === size && h.digest("hex") === sha256;
}
