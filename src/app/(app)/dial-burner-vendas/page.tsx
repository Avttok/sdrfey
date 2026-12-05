import type { Metadata } from "next";
import { DialBurner } from "@/components/dial-burner";
import { DialerSetupCard } from "@/components/dialer-setup";
import { dialerMissing } from "@/modules/vocall/readiness";
import { dialerAllowedHere } from "@/modules/vocall/where";
import { requirePerm } from "@/modules/auth/guard";

export const metadata: Metadata = { title: "Dial Burner · Vendas" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requirePerm("tab.dial_burner_vendas");
  const where = await dialerAllowedHere();
  if (!where.ok) return <div className="mx-auto mt-16 max-w-md rounded-2xl border border-line bg-panel p-6 text-center"><h1 className="text-lg font-bold">Dial Burner</h1><p className="mt-2 text-sm text-muted">{where.off ? "O Adm desativou o Dial Burner do site." : where.inApp ? "Aqui no app o Dial Burner está desligado. O Adm liberou só no navegador." : "O Adm deixou o Dial Burner funcionando só dentro do app VocallPhone."}</p></div>;
  const missing = await dialerMissing(user.id, user.isAdmin || !!user.permissions["fn.dialer"]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {missing?.length ? <DialerSetupCard missing={missing} /> : <DialBurner area="vendas" />}
    </div>
  );
}
