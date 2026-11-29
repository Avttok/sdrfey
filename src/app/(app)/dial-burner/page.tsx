import type { Metadata } from "next";
import { Flame } from "lucide-react";
import { DialBurner } from "@/components/dial-burner";
import { PageHead } from "@/components/page-head";
import { requirePerm } from "@/modules/auth/guard";

export const metadata: Metadata = { title: "Dial Burner" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requirePerm("tab.dial_burner");
  return (
    <div className="space-y-5">
      <PageHead icon={Flame} title="Dial Burner" subtitle="Corra uma lista de telefones o mais rápido possível: quem não atende é qualificado sozinho e a próxima ligação já sai." />
      <DialBurner />
    </div>
  );
}
