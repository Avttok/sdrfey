import { redirect } from "next/navigation";

/** O teste do telefone no navegador virou uma aba de Ligações. */
export default function Page() { redirect("/admin/ligacoes?aba=navegador"); }
