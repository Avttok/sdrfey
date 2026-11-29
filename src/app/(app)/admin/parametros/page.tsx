import { Settings2 } from "lucide-react";
import { SettingsForm } from "@/components/admin/settings-form";
import { PageHead } from "@/components/page-head";
import { getSettings } from "@/modules/settings/get";

export const dynamic = "force-dynamic";

export default async function Page() {
  return (
    <div className="space-y-5">
      <PageHead icon={Settings2} hex="#64748b" title="Parâmetros" subtitle="SDR: regras do sorteio · Vendas: avisos das negociações · Segurança do acesso." />
      <SettingsForm initial={await getSettings()} />
    </div>
  );
}
