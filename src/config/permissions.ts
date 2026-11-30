import type { Role } from "./roles";

/**
 * Tudo o que o Adm pode liberar ou bloquear: abas, blocos do painel e funções.
 * O Adm sempre tem tudo. Para os outros: ajuste da pessoa > ajuste do cargo (Adm) > padrão abaixo.
 * Para criar uma permissão nova, acrescente uma linha aqui; ela aparece sozinha na tela do Adm.
 */
export type PermissionDef = { key: string; label: string; group: "Abas" | "Painel" | "Funções"; defaults: Role[] };

export const PERMISSIONS: PermissionDef[] = [
  { key: "tab.painel", label: "Aba Dashboard", group: "Abas", defaults: ["user", "manager", "seller"] },
  { key: "tab.comecar", label: "Aba SDR: Shuffler Prospecção", group: "Abas", defaults: ["user", "manager"] },
  { key: "tab.leads", label: "Aba Leads", group: "Abas", defaults: ["user", "manager", "seller"] },
  { key: "tab.historico", label: "Aba SDR: Histórico (atendimentos)", group: "Abas", defaults: ["user", "manager"] },
  { key: "tab.historico_vendas", label: "Aba Vendas: Histórico (negociações)", group: "Abas", defaults: ["seller", "manager"] },
  { key: "tab.visitas", label: "Aba Visitas", group: "Abas", defaults: ["user", "manager"] },
  { key: "tab.registro", label: "Aba Registro de atividades", group: "Abas", defaults: ["manager"] },
  { key: "tab.metas", label: "Aba SDR: Metas", group: "Abas", defaults: ["manager"] },
  { key: "tab.metas_vendas", label: "Aba Vendas: Metas", group: "Abas", defaults: ["seller", "manager"] },
  { key: "tab.representantes", label: "Aba Representantes", group: "Abas", defaults: ["manager"] },

  { key: "tab.negociacoes", label: "Aba Vendas: Negociações", group: "Abas", defaults: ["seller", "manager"] },
  { key: "tab.dial_burner", label: "Aba SDR: Dial Burner (ligações em sequência, leads do Shuffler)", group: "Abas", defaults: ["user", "manager"] },
  { key: "tab.dial_burner_vendas", label: "Aba Vendas: Dial Burner (ligações em sequência, leads inativos)", group: "Abas", defaults: ["seller", "manager"] },
  { key: "tab.lista_flow", label: "Aba SDR: Lista Flow", group: "Abas", defaults: ["user", "manager"] },
  { key: "tab.tarefas", label: "Aba SDR: Tarefas", group: "Abas", defaults: ["user", "manager"] },
  { key: "tab.tarefas_vendas", label: "Aba Vendas: Tarefas", group: "Abas", defaults: ["seller", "manager"] },
  { key: "tab.lista_flow_vendas", label: "Aba Vendas: Lista Flow", group: "Abas", defaults: ["seller", "manager"] },
  { key: "tab.transportadoras", label: "Aba Transportadoras (consultar)", group: "Abas", defaults: ["seller", "manager"] },
  { key: "tab.email", label: "Aba Opções: E-mail (modelos pessoais)", group: "Abas", defaults: ["user", "seller", "manager"] },
  { key: "tab.scripts", label: "Aba Opções: Scripts de ligação", group: "Abas", defaults: ["user", "seller", "manager"] },
  { key: "tab.shuffler_vendas", label: "Aba Vendas: Shuffler Vendas (leads inativos)", group: "Abas", defaults: ["seller", "manager"] },

  { key: "tab.exportar", label: "Aba Exportar (baixar planilhas)", group: "Abas", defaults: ["manager"] },
  { key: "fn.dialer", label: "Função: Ligar pelo discador (VocallPhone) e ver o telefone do sistema", group: "Funções", defaults: ["user", "manager", "seller"] },
  { key: "fn.roteiro", label: "Função: Roteiro durante a ligação", group: "Funções", defaults: ["user", "manager", "seller"] },
  { key: "export.leads", label: "Exportar: Leads (contatos, Receita, internet, tags e andamento)", group: "Funções", defaults: ["manager"] },
  { key: "export.negociacoes", label: "Exportar: Negociações (etapas, valores, cotações e pedidos)", group: "Funções", defaults: ["manager"] },
  { key: "export.visitas", label: "Exportar: Visitas", group: "Funções", defaults: ["manager"] },
  { key: "export.interacoes", label: "Exportar: Contatos registrados (ligações, WhatsApp, e-mails)", group: "Funções", defaults: ["manager"] },
  { key: "export.atendimentos", label: "Exportar: Atendimentos do Shuffler (tempo e resultado)", group: "Funções", defaults: ["manager"] },
  { key: "export.representantes", label: "Exportar: Representantes", group: "Funções", defaults: ["manager"] },
  { key: "export.usuarios", label: "Exportar: Equipe (contas, cargos e metas)", group: "Funções", defaults: [] },
  { key: "export.registro", label: "Exportar: Registro de atividades", group: "Funções", defaults: [] },
  { key: "export.toques", label: "Exportar: Ligações e toques (resultado, duração, gravação)", group: "Funções", defaults: ["manager"] },
  { key: "export.tarefas", label: "Exportar: Tarefas", group: "Funções", defaults: ["manager"] },
  { key: "export.pessoas", label: "Exportar: Pessoas e contatos das empresas", group: "Funções", defaults: ["manager"] },
  { key: "export.consultas", label: "Exportar: Consultas de CNPJ", group: "Funções", defaults: [] },

  { key: "panel.equipe", label: "Ver números da equipe toda (sem isso, só os próprios)", group: "Painel", defaults: ["manager"] },
  { key: "panel.kpi.contatos", label: "Indicador: Contatos", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.meta", label: "Indicador: Meta atendidos", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.meta_agend", label: "Indicador: Meta agendados", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.meta_ligacoes", label: "Indicador: Meta ligações", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.meta_convertidos", label: "Indicador: Meta convertidos", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.qualificados", label: "Indicador: Qualificados", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.agendados", label: "Indicador: Agendados", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.taxa_qualif", label: "Indicador: Taxa de qualificação", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.taxa_agend", label: "Indicador: Taxa de agendamento", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.tempo", label: "Indicador: Tempo por lead", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.novos", label: "Indicador: Leads novos", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.media_dia", label: "Indicador: Média por dia", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.ligacoes", label: "Indicador: Ligações", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.convertidos", label: "Indicador: Convertidos", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.descartados", label: "Indicador: Descartados", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.visitas_ok", label: "Indicador: Visitas confirmadas/realizadas", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.tempo_total", label: "Indicador: Tempo total atendendo", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.vendas_origem", label: "Indicador: Vendas originadas", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.lig_feitas", label: "Indicador: Ligações feitas (total, bate com a EOX)", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.lig_atendidas", label: "Indicador: Ligações atendidas", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.taxa_atendimento", label: "Indicador: Taxa de atendimento", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.tempo_conversa", label: "Indicador: Tempo de conversa", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.lig_sem_resposta", label: "Indicador: Ligações sem resposta", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.numeros_errados", label: "Indicador: Números errados", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.aproveitamento", label: "Indicador: Aproveitamento", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.melhor_dia", label: "Indicador: Melhor dia", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.leads_tocados", label: "Indicador: Leads contatados", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.toques_lead", label: "Indicador: Contatos por lead", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.multicanal", label: "Indicador: Lead em 2+ meios", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.lig_caixa_postal", label: "Indicador: Caixa postal", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.maior_ligacao", label: "Indicador: Maior ligação", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.lig_pessoa", label: "Indicador: Falou com pessoa certa", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.zap_enviados", label: "Indicador: WhatsApp enviados", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.zap_resposta", label: "Indicador: Resposta no WhatsApp", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.email_enviados", label: "Indicador: E-mails enviados", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.email_resposta", label: "Indicador: Resposta no e-mail", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.email_voltou", label: "Indicador: E-mails que voltaram", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.sem_resultado", label: "Indicador: Contatos sem resultado", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.kpi.sequencia", label: "Indicador: Sequência de dias", group: "Painel", defaults: ["user", "manager"] },
  { key: "panel.ranking", label: "Ranking da equipe", group: "Painel", defaults: ["manager"] },
  { key: "panel.funil", label: "Funil", group: "Painel", defaults: ["manager"] },
  { key: "panel.horas", label: "Atividade por hora", group: "Painel", defaults: ["manager"] },
  { key: "panel.meios", label: "Meios de contato", group: "Painel", defaults: ["manager"] },
  { key: "panel.temperatura", label: "Interesse (Frio/Morno/Quente)", group: "Painel", defaults: ["manager"] },
  { key: "panel.estoque", label: "Leads (estoque)", group: "Painel", defaults: ["manager"] },
  { key: "panel.alertas", label: "Alertas", group: "Painel", defaults: ["manager"] },
  { key: "panel.agendamentos", label: "Agendamentos recentes", group: "Painel", defaults: ["user", "manager"] },

  { key: "panel.vendas", label: "Bloco Vendas da equipe (dashboard)", group: "Painel", defaults: ["manager"] },

  { key: "carriers.edit", label: "Cadastrar, editar e importar transportadoras", group: "Funções", defaults: ["manager"] },
  { key: "deals.team", label: "Ver e atender as negociações de toda a equipe (sem isso, só as próprias e as sem dono)", group: "Funções", defaults: ["manager"] },
  { key: "deals.delete", label: "Apagar e resetar negociações (tudo fica no Registro do Adm)", group: "Funções", defaults: ["manager"] },
  { key: "tab.desempenho", label: "Aba SDR: Desempenho (exportar planilhas)", group: "Abas", defaults: ["user", "manager"] },
  { key: "tab.desempenho_vendas", label: "Aba Vendas: Desempenho (exportar planilhas)", group: "Abas", defaults: ["seller", "manager"] },
  { key: "desempenho.equipe", label: "Desempenho: exportar também os números de outras pessoas (sem isso, só os próprios)", group: "Funções", defaults: ["manager"] },
  { key: "visits.team", label: "Ver as visitas agendadas por toda a equipe (sem isso, só as próprias)", group: "Funções", defaults: ["manager"] },
  { key: "lead.edit", label: "Editar qualquer dado de um lead", group: "Funções", defaults: ["manager"] },
  { key: "lead.release", label: "Liberar lead que está com outra pessoa", group: "Funções", defaults: ["manager"] },
  { key: "rep.edit", label: "Criar e editar representantes", group: "Funções", defaults: ["manager"] },
  { key: "audit.revert", label: "Reverter alterações pelo Registro", group: "Funções", defaults: [] },
  { key: "goals.edit", label: "Alterar metas da equipe: padrão (global) e de qualquer pessoa", group: "Funções", defaults: [] },
  { key: "chat.use", label: "Usar o chat interno", group: "Funções", defaults: ["user", "seller", "manager"] },
  { key: "goals.edit.own", label: "Alterar só a própria meta (sem mexer na global nem na dos outros)", group: "Funções", defaults: [] },
];

export const PERMISSION_KEYS = PERMISSIONS.map((p) => p.key);
export type PermissionKey = (typeof PERMISSIONS)[number]["key"];
export type PermissionMap = Record<string, boolean>;
export type RoleOverrides = Partial<Record<Role, PermissionMap>>;

/** Permissões que só existem para o Adm (nunca aparecem como opção para outros). */
export const ADMIN_ONLY = ["Administração"] as const;

/** A que público cada permissão pertence: serve para separar os interruptores por categoria de cargo. */
export type PermissionDomain = "SDR" | "Vendas" | "Gestão" | "Geral";
export const DOMAINS: { key: PermissionDomain; label: string; hint: string }[] = [
  { key: "SDR", label: "SDR", hint: "Operador: prospecção e visitas" },
  { key: "Vendas", label: "Vendas", hint: "Vendedor: negociações e cotações" },
  { key: "Gestão", label: "Gestão", hint: "Equipe, números e edição" },
  { key: "Geral", label: "Geral", hint: "Vale para todos os cargos" },
];
const SDR_KEYS = new Set(["tab.comecar", "tab.historico", "tab.visitas", "tab.metas", "tab.lista_flow", "tab.tarefas", "tab.desempenho", "tab.dial_burner", "visits.team", "panel.agendamentos"]);
const SALES_KEYS = new Set(["tab.negociacoes", "tab.transportadoras", "carriers.edit", "deals.team", "deals.delete", "panel.vendas"]);
const GENERAL_KEYS = new Set(["tab.painel", "tab.leads", "tab.email", "tab.scripts", "chat.use", "fn.dialer", "fn.roteiro"]);
export function domainOf(key: string): PermissionDomain {
  if (key.endsWith("_vendas") || SALES_KEYS.has(key)) return "Vendas";
  if (SDR_KEYS.has(key) || key.startsWith("panel.kpi.")) return "SDR";
  if (GENERAL_KEYS.has(key)) return "Geral";
  return "Gestão";
}
