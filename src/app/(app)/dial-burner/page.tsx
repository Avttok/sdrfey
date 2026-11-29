import type { Metadata } from "next";
import { DialBurner } from "@/components/dial-burner";
import { requirePerm } from "@/modules/auth/guard";

export const metadata: Metadata = { title: "Dial Burner" };
export const dynamic = "force-dynamic";

export default async function Page() {
  await requirePerm("tab.dial_burner");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DialBurner area="sdr" />
    </div>
  );
}
