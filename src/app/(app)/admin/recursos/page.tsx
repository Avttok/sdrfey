import { FlaskConical } from "lucide-react";
import { FeatureSwitches } from "@/components/admin/feature-switches";
import { PageHead } from "@/components/page-head";
import { requireAdmin } from "@/modules/auth/guard";
import type { GlobalPerms } from "@/modules/permissions/resolve";
import { settingValue } from "@/modules/settings/get";

export const dynamic = "force-dynamic";

export default async function Page() {
  await requireAdmin();
  const glob = ((await settingValue("permission_global")) ?? {}) as GlobalPerms;
  return (
    <div className="space-y-5">
      <PageHead icon={FlaskConical} hex="#f59e0b" title="Recursos em teste" subtitle="Esconda uma aba ou função de todo mundo até conferir que está tudo certo. Liberado, ela segue as Permissões por cargo e por pessoa." />
      <FeatureSwitches initial={glob} />
    </div>
  );
}
