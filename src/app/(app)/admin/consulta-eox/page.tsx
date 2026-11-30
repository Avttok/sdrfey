import { redirect } from "next/navigation";

/** A Consulta EOX virou uma aba da tela da EOX. */
export default function Page() { redirect("/admin/eox?aba=consulta"); }
