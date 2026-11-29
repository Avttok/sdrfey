import type { Metadata } from "next";
import { asc } from "drizzle-orm";
import { MapPin, Truck, CheckCircle2, Scale } from "lucide-react";
import Link from "next/link";
import { FileUp } from "lucide-react";
import { CarriersView, NewCarrierButton } from "@/components/carriers-view";
import { PageHead } from "@/components/page-head";
import { carriers, db } from "@/db";
import type { CarrierRow, FreightMode } from "@/config/carriers";
import { requirePerm } from "@/modules/auth/guard";

export const metadata: Metadata = { title: "Transportadoras" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const me = await requirePerm("tab.transportadoras");
  const rows = await db.select().from(carriers).orderBy(asc(carriers.uf), asc(carriers.mode), asc(carriers.name));
  const list: CarrierRow[] = rows.map((r) => ({ id: r.id, uf: r.uf, mode: r.mode as FreightMode, name: r.name, capitalPct: r.capitalPct, interiorPct: r.interiorPct, capitalDays: r.capitalDays, interiorDays: r.interiorDays, aroundPct: r.aroundPct, aroundDays: r.aroundDays, minCents: r.minCents, contact: r.contact, note: r.note, active: r.active }));
  const canEdit = me.isAdmin || !!me.permissions["carriers.edit"];
  const active = list.filter((c) => c.active);
  const cheapest = active.filter((c) => c.capitalPct != null).sort((a, b) => a.capitalPct! - b.capitalPct!)[0];
  return (
    <div className="space-y-5">
      <PageHead icon={Truck} title="Transportadoras" subtitle="Frete por estado e região (capital, redondezas e interior), prazo e calculadora para comparar um pedido." hex="#f59e0b"
        stats={[
          { icon: Truck, label: "Cadastradas", value: list.length, hex: "#f59e0b" },
          { icon: CheckCircle2, label: "Ativas", value: active.length, hex: "#10b981" },
          { icon: MapPin, label: "Estados atendidos", value: new Set(active.map((c) => c.uf)).size, hex: "#14b8a6" },
          { icon: Scale, label: "Menor % na capital", value: cheapest ? `${String(cheapest.capitalPct).replace(".", ",")}%` : "—", hint: cheapest ? `${cheapest.name} · ${cheapest.uf}` : undefined, hex: "#6366f1" },
        ]}>
        {canEdit && <><NewCarrierButton /><Link href="/transportadoras/importar" className="inline-flex items-center gap-2 rounded-xl border border-line bg-panel px-4 py-2.5 text-sm font-medium transition hover:border-accent/50"><FileUp size={16} aria-hidden /> Importar planilha</Link></>}
      </PageHead>
      <CarriersView rows={list} canEdit={canEdit} />
    </div>
  );
}
