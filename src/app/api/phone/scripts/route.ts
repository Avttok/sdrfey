import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, leads } from "@/db";
import { GOALS, fillScript, guessSegment, moodOf, sayOf, type ScriptGoal } from "@/config/scripts";
import { authPhone } from "@/modules/phone/keys";
import { suggestGoal } from "@/modules/scripts/goal";
import { listScriptsFor, scriptById } from "@/modules/scripts/list";
import { saveScriptRunFor } from "@/modules/scripts/run-core";

export const dynamic = "force-dynamic";

/**
 * Roteiro dentro do app VocallPhone (só leitura: o app mostra as falas, as respostas e o caminho; quem registra a rodada é o site).
 * ?leadId=N → lista de scripts do lead (o sugerido primeiro). ?id=S&leadId=N → o script com as falas já preenchidas.
 */
export async function GET(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const leadId = Number(q.get("leadId")) || null, id = Number(q.get("id")) || null;
  const [lead] = leadId ? await db.select({ company: leads.company, tradeName: leads.tradeName, contactName: leads.contactName, city: leads.city }).from(leads).where(eq(leads.id, leadId)) : [];
  const vars = { empresa: lead?.tradeName || lead?.company || null, contato: lead?.contactName ?? null, cidade: lead?.city ?? null, meunome: a.name.split(/\s+/)[0] };
  if (id) {
    const s = await scriptById(a.userId, id);
    if (!s) return NextResponse.json({ ok: false, message: "Script não encontrado." }, { status: 404 });
    return NextResponse.json({
      ok: true,
      script: {
        id: s.id, title: s.title, goal: s.goal, segment: s.segment, startId: s.startId,
        nodes: s.nodes.map((n) => ({ id: n.id, type: n.type, title: n.title, mood: moodOf(n), say: fillScript(sayOf(n, "normal"), vars), tip: n.tip ? fillScript(n.tip, vars) : null, outcome: n.outcome ?? null, options: n.options.map((o) => ({ label: o.label, to: o.to, kind: o.kind })) })),
      },
    }, { headers: { "Cache-Control": "no-store" } });
  }
  const goal: ScriptGoal = leadId ? await suggestGoal(leadId, "sdr").catch(() => "sdr" as const) : "sdr";
  const list = await listScriptsFor(a.userId, goal, guessSegment(lead?.tradeName, lead?.company));
  const rank = (g: string) => (g === goal ? 0 : 1);
  return NextResponse.json({
    ok: true, goal, goalLabel: GOALS[goal].label,
    list: list.map((s) => ({ id: s.id, title: s.title, goal: s.goal, goalLabel: GOALS[s.goal].label, segment: s.segment, summary: s.summary, suggested: s.goal === goal })).sort((x, y) => rank(x.goal) - rank(y.goal)),
  }, { headers: { "Cache-Control": "no-store" } });
}

/** O app grava o andamento da rodada do roteiro (o mesmo registro do site: aparece no histórico e gera as tarefas do caminho ao terminar). */
export async function POST(req: Request) {
  const a = await authPhone(req);
  if (!a) return NextResponse.json({ ok: false, message: "Chave inválida." }, { status: 401 });
  const b = (await req.json().catch(() => null)) as { leadId?: number; run?: unknown } | null;
  if (!b || !Number.isInteger(b.leadId)) return NextResponse.json({ ok: false, message: "Falta o lead." }, { status: 400 });
  const r = await saveScriptRunFor(a.userId, b.leadId as number, b.run, "sdr");
  return NextResponse.json(r.ok ? { ok: true } : { ok: false, message: "Rodada inválida." }, { status: r.ok ? 200 : 400 });
}
