/** E-mail de contabilidade: o sistema não usa para contato (nem mostra na etapa de e-mail). A tag "Contabilidade" fica para a pessoa aplicar. */
export const isAccountingEmail = (v: string | null | undefined): boolean => /contab/i.test(v ?? "");
