import type { Metadata } from "next";
import { DialBurner } from "@/components/dial-burner";
import { DialerSetupCard } from "@/components/dialer-setup";
import { dialerMissing } from "@/modules/vocall/readiness";
import { requirePerm } from "@/modules/auth/guard";

export const metadata: Metadata = { title: "Dial Burner · Vendas" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const user = await requirePerm("tab.dial_burner_vendas");
  const missing = await dialerMissing(user.id, user.isAdmin || !!user.permissions["fn.dialer"]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {missing?.length ? <DialerSetupCard missing={missing} /> : <DialBurner area="vendas" />}
    </div>
  );
}
