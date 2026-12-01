import { NextResponse } from "next/server";
import { latestRelease } from "@/modules/phone/releases";

export const dynamic = "force-dynamic";

/** O app confere aqui se há versão nova. Público (é só o número e o hash); o arquivo é conferido pelo hash no app. */
export async function GET() {
  const r = await latestRelease();
  if (!r) return NextResponse.json({}, { status: 404, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ build: r.build, file: `app-${r.build}.asar`, sha256: r.sha256, notes: r.notes ?? "" }, { headers: { "Cache-Control": "no-store" } });
}
