import type { Metadata } from "next";
import { Flame } from "lucide-react";
import { DialBurner } from "@/components/dial-burner";
import { PageHead } from "@/components/page-head";
import { hasRole } from "@/config/roles";
import { requirePerm } from "@/modules/auth/guard";

export const metadata: Metadata = { title: "Dial Burner" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await requirePerm("tab.dial_burner");
  return (
    <div className="space-y-5">
      <PageHead icon={Flame} title="Dial Burner" subtitle="Um Shuffler ultra rápido: liga para os leads do sistema em sequência e só abre o atendimento quando um contato fisga." />
      <DialBurner canSales={hasRole(me.roles, "seller") && !!(me.isAdmin || me.permissions["tab.shuffler_vendas"])} />
    </div>
  );
}
