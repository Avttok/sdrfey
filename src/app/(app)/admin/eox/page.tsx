import { Link2 } from "lucide-react";
import { EoxHub } from "@/components/admin/eox-hub";
import { PageHead } from "@/components/page-head";
import { requireAdmin } from "@/modules/auth/guard";
import { eoxCoverage } from "@/modules/eox/actions";
import { eoxReady } from "@/modules/eox/config";
import { loadConsultOptions } from "@/modules/eox/consult";
import { eoxDock } from "@/modules/eox/consult-daemon";
import { asc, eq } from "drizzle-orm";
import { parseBlockRules, parseQualRules, QUAL_BLOCKS_KEY, QUAL_RULES_KEY } from "@/config/eox-qualify-fields";
import { db, users } from "@/db";
import { settingValue } from "@/modules/settings/get";
import { loadEox } from "@/modules/eox/sync";
import { importHistory } from "@/modules/import/history";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const me = await requireAdmin();
  const { aba } = await searchParams;
  const [cfg, cov, hist, dock, options, qualRaw, blocksRaw, people] = await Promise.all([loadEox(), eoxCoverage(), importHistory(60), eoxDock(me), loadConsultOptions(), settingValue(QUAL_RULES_KEY), settingValue(QUAL_BLOCKS_KEY), db.select({ id: users.id, name: users.name }).from(users).where(eq(users.active, true)).orderBy(asc(users.name))]);
  const qualRules = parseQualRules(qualRaw), qualBlocks = parseBlockRules(blocksRaw);
  // a chave de acesso nunca sai do servidor
  return <div className="space-y-5"><PageHead icon={Link2} hex="#8b5cf6" title="EOX" subtitle="Conexão com a API, consulta dos leads, busca dos Códigos, importação das planilhas e qualificação pelo discador." /><EoxHub qualBlocks={qualBlocks} qualRules={qualRules} people={people} cfg={{ ...cfg, accessKey: "" }} hasKey={!!cfg.accessKey} coverage={cov} history={hist} ready={eoxReady(cfg)} dock={dock} options={options} initialTab={aba} /></div>;
}
