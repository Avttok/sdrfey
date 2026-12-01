import { NextResponse } from "next/server";
import { releaseByBuild, streamRelease } from "@/modules/phone/releases";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Baixa o app.asar de uma versão (app-<build>.asar). */
export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const m = /^app-(\d{1,6})\.asar$/.exec(file);
  const r = m ? await releaseByBuild(Number(m[1])) : null;
  if (!r) return NextResponse.json({ ok: false }, { status: 404 });
  return new Response(streamRelease(r.id), { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(r.size), "Cache-Control": "no-store" } });
}
