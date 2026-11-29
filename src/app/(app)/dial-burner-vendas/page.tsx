import type { Metadata } from "next";
import { DialBurner } from "@/components/dial-burner";
import { requirePerm } from "@/modules/auth/guard";

export const metadata: Metadata = { title: "Dial Burner · Vendas" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requirePerm("tab.dial_burner_vendas");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DialBurner area="vendas" />
    </div>
  );
}
