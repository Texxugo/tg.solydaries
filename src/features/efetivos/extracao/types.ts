import type {
  EfetivoExtraidoConfianca,
  EfetivoExtraidoExcecao,
  ExtracaoEfetivoStatus,
  RelatorioEfetivoStatus,
} from "@/db/schema";

/**
 * Tipos e rotulos da extracao do efetivo (fase 2), lidos pela tela do grupo.
 * Modulo sem runtime de servidor: o componente client do botao importa daqui.
 */

export const STATUS_DA_EXTRACAO: Record<ExtracaoEfetivoStatus, string> = {
  em_andamento: "Em andamento",
  concluida: "Concluida",
  erro: "Erro",
};

export const STATUS_DO_RELATORIO: Record<RelatorioEfetivoStatus, string> = {
  a_confirmar: "A confirmar",
  confirmado: "Confirmado",
  descartado: "Descartado",
  substituido: "Substituido",
};

export const EXCECOES_EXTRAIDAS: Record<EfetivoExtraidoExcecao, string> = {
  cobertura: "Cobertura",
  ft: "Folga trabalhada",
  troca: "Troca",
  sem_cobertura: "Sem cobertura",
};

export const CONFIANCAS: Record<EfetivoExtraidoConfianca, string> = {
  alta: "Alta",
  media: "Media",
  baixa: "Baixa",
};

/** Quantas extracoes a tela do grupo mostra (as mais recentes). */
export const EXTRACOES_NA_TELA = 10;

export type RegistroExtraidoNaTela = {
  id: string;
  /** O local do cadastro, ou o texto do lider quando nao casou. */
  local: string | null;
  localCasado: boolean;
  vaga: string | null;
  /** O nome do cadastro, ou o texto do lider quando nao casou. */
  pessoa: string;
  pessoaCasada: boolean;
  freelancer: boolean;
  possivelFreelancer: boolean;
  /** "06:00-18:00", "06:00-?" ou `null`. */
  horario: string | null;
  escala: string | null;
  excecao: string | null;
  confianca: EfetivoExtraidoConfianca;
};

export type RelatorioExtraidoNaTela = {
  id: string;
  status: RelatorioEfetivoStatus;
  posto: string;
  postoCasado: boolean;
  data: string;
  dataInferida: boolean;
  periodo: string | null;
  cidade: string | null;
  /** A hora da mensagem de onde saiu, "07:12". */
  horaDaMensagem: string | null;
  lideranca: string[];
  alertas: string[];
  registros: RegistroExtraidoNaTela[];
};

export type ExtracaoNaTela = {
  id: string;
  dia: string;
  diaIso: string;
  status: ExtracaoEfetivoStatus;
  iniciadaEm: string;
  mensagens: number;
  modelo: string;
  erro: string | null;
  /** "12.345 entrada · 1.234 saida" ou `null` (sem resposta). */
  tokens: string | null;
  relatorios: RelatorioExtraidoNaTela[];
};

export type ExtrairState = { status: "idle" | "success" | "error"; mensagem?: string };

export const estadoInicialExtrair: ExtrairState = { status: "idle" };
