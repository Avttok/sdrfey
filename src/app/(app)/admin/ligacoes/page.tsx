import { asc, desc, eq, isNull } from "drizzle-orm";
import { PhoneCall } from "lucide-react";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { RoteiroSwitch } from "@/components/admin/roteiro-switch";
import { VocallAdmin } from "@/components/admin/vocall-admin";
import { WebPhoneTest } from "@/components/admin/web-phone-test";
import { PageHead } from "@/components/page-head";
import { DiagnosticExport } from "@/components/diagnostic-export";
import { PhoneAppAdmin } from "@/components/admin/phone-app-admin";
import { db, phoneKeys, phoneReleases, users } from "@/db";
import { requireAdmin } from "@/modules/auth/guard";
import { getSettings, settingValue } from "@/modules/settings/get";
import { parseVocall, VOCALL_KEY } from "@/modules/vocall/config";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const me = await requireAdmin();
  const { aba } = await searchParams;
  const [raw, rows, st, rels, keys] = await Promise.all([settingValue(VOCALL_KEY), db.select({ id: users.id, name: users.name, agentId: users.vocallAgentId, ramal: users.vocallRamal }).from(users).orderBy(asc(users.name)), getSettings(), db.select().from(phoneReleases).orderBy(desc(phoneReleases.build)), db.select({ id: phoneKeys.id, name: users.name, label: phoneKeys.label, lastUsedAt: phoneKeys.lastUsedAt, lastBuild: phoneKeys.lastBuild, lastVersion: phoneKeys.lastVersion, lastInfo: phoneKeys.lastInfo }).from(phoneKeys).innerJoin(users, eq(users.id, phoneKeys.userId)).where(isNull(phoneKeys.revokedAt)).orderBy(desc(phoneKeys.lastUsedAt))]);
  const cfg = parseVocall(raw);
  const mine = rows.find((r) => r.id === me.id);
  return (
    <div className="space-y-5">
      <PageHead icon={PhoneCall} hex="#3b82f6" title="Ligações (VocallPhone)" subtitle="Botão Ligar direto do sistema, discador, roteiro durante a ligação e teste do telefone no navegador." />
      <AdminTabs initial={aba} tabs={[
        { key: "sistema", label: "Ligar pelo sistema", icon: "settings", content: <div className="space-y-5"><DiagnosticExport isAdmin /><RoteiroSwitch initial={st.roteiro_on === 1} /><VocallAdmin initial={cfg} people={rows.map((r) => ({ id: r.id, name: r.name, agentId: r.agentId ?? "", ramal: r.ramal ?? "" }))} /></div> },
        { key: "navegador", label: "Telefone no navegador (teste)", icon: "headset", content: <WebPhoneTest cfg={{ host: cfg.host, port: cfg.port, secure: cfg.secure, dac: cfg.dac, senha: cfg.senha, prefix: cfg.prefix }} agentId={mine?.agentId ?? ""} ramal={mine?.ramal ?? ""} /> },
        { key: "app", label: "App do computador", icon: "app", content: <PhoneAppAdmin releases={rels.map((r) => ({ id: r.id, build: r.build, size: r.size, notes: r.notes, active: r.active, ready: r.ready, createdAt: r.createdAt.toISOString() }))} computers={keys.map((k) => ({ id: k.id, name: k.name, label: k.label, lastUsedAt: k.lastUsedAt?.toISOString() ?? null, build: k.lastBuild, version: k.lastVersion, info: (k.lastInfo ?? {}) as Record<string, string> }))} /> },
      ]} />
    </div>
  );
}
