import type { Metadata } from "next";
import { Flame } from "lucide-react";
import { DialBurner } from "@/components/dial-burner";
import { PageHead } from "@/components/page-head";
import { requirePerm } from "@/modules/auth/guard";

export const metadata: Metadata = { title: "Dial Burner · Vendas" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requirePerm("tab.dial_burner_vendas");
  return (
    <div className="space-y-5">
      <PageHead icon={Flame} hex="#16a34a" title="Dial Burner" subtitle="Um Shuffler ultra rápido: liga para os leads inativos em sequência e só abre o atendimento quando um contato atende." />
      <DialBurner area="vendas" />
    </div>
  );
}
