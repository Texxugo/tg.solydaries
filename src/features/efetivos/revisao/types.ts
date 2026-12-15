import type { EfetivoExtraidoConfianca, RelatorioEfetivoStatus } from "@/db/schema";
import type { PessoaEscolhida } from "@/features/efetivos/components/campo-pessoa-do-efetivo";
import type { LocalDoPosto, PostoDoLancamento, TipoDoLancamento } from "@/features/efetivos/types";

/**
 * Tipos da revisao dos relatorios extraidos (fase 3). Modulo sem runtime de
 * servidor: o formulario (client) importa daqui.
 */

export const ROTA_REVISAO = "/efetivos/revisao";

export function hrefDoRelatorio(id: string) {
  return `${ROTA_REVISAO}/${id}`;
}

/** Os status que a fila filtra. `substituido` e do job, e nao entra na lista. */
export const STATUS_DA_FILA = ["a_confirmar", "confirmado", "descartado"] as const;

export type StatusDaFila = (typeof STATUS_DA_FILA)[number];

export const RELATORIOS_POR_PAGINA = 20;

/** Quantos lancamentos um relatorio confirma de uma vez, no maximo. */
export const MAXIMO_DA_REVISAO = 100;

export function hrefDaFila(filtros: { status: StatusDaFila; pagina?: number }) {
  const parametros = new URLSearchParams();

  if (filtros.status !== "a_confirmar") {
    parametros.set("status", filtros.status);
  }

  if (filtros.pagina && filtros.pagina > 1) {
    parametros.set("pagina", String(filtros.pagina));
  }

  const busca = parametros.toString();
  return busca ? `${ROTA_REVISAO}?${busca}` : ROTA_REVISAO;
}

/** Uma linha da fila de revisao. */
export type RelatorioNaFila = {
  id: string;
  status: RelatorioEfetivoStatus;
  /** `DD/MM/AAAA`. */
  data: string;
  dataInferida: boolean;
  /** O codigo do posto casado, ou o texto da mensagem entre aspas. */
  posto: string;
  postoCasado: boolean;
  grupo: string;
  /** "10/12 07:12": quando a mensagem chegou. */
  recebida: string | null;
  registros: number;
  /** Registros que precisam de olhar: pessoa ou local sem casar, confianca baixa. */
  pendencias: number;
  alertas: number;
  /** Quem confirmou ou descartou, e quando. */
  revisao: { nome: string | null; em: string } | null;
};

export type PaginaDaFila = {
  relatorios: RelatorioNaFila[];
  total: number;
  pagina: number;
  paginas: number;
  /** Quantos estao a confirmar, qualquer que seja o filtro. */
  aConfirmar: number;
};

/**
 * Uma linha do formulario de revisao, ja com o que o Claude leu e o que o
 * portal sugeriu. `extraidoId` nulo e a linha acrescentada na tela.
 */
export type LinhaDaRevisao = {
  chave: string;
  extraidoId: string | null;
  incluir: boolean;
  pessoa: PessoaEscolhida | null;
  /** O nome como veio na mensagem. */
  pessoaTexto: string;
  /** Sem pessoa escolhida: quantos do cadastro casam com o nome (0 = nenhum). */
  possiveis: number;
  possivelFreelancer: boolean;
  localId: string;
  localTexto: string | null;
  vaga: string | null;
  entrada: string;
  saida: string;
  escala: string | null;
  /** O tipo de excecao do portal; vazio e "sem excecao". */
  tipoId: string;
  /** "Cobertura · cobrindo Ana" — o que o Claude leu, para conferir. */
  excecaoLida: string | null;
  contraparte: PessoaEscolhida | null;
  contraparteTexto: string | null;
  postoOrigemId: string;
  observacao: string;
  confianca: EfetivoExtraidoConfianca | null;
  /** A pessoa ja esta lancada neste posto e data: a linha vem desmarcada. */
  jaLancada: boolean;
  /** O registro virou lancamento na confirmacao deste relatorio. */
  lancado: boolean;
  /** O que foi preenchido pelo portal, e nao casado pelo Claude. */
  sugerido: { pessoa: boolean; local: boolean; contraparte: boolean; tipo: boolean };
  /** Por que a linha merece olhar (sem horario, vaga sem efetivo...). */
  notas: string[];
};

/** Tudo o que a tela de um relatorio precisa. */
export type RelatorioParaRevisar = {
  id: string;
  status: RelatorioEfetivoStatus;
  revisao: { nome: string | null; em: string } | null;
  data: string;
  dataInferida: boolean;
  postoId: string;
  postoTexto: string | null;
  postoSugerido: boolean;
  cidade: string | null;
  periodo: string | null;
  alertas: string[];
  lideranca: { papel: string; nome: string; pessoa: PessoaEscolhida | null }[];
  grupo: { id: string; nome: string };
  mensagem: {
    id: string;
    texto: string | null;
    remetente: string | null;
    recebida: string;
    /** O dia do envio, no fuso do portal: o dia do grupo em que ela esta. */
    dia: string;
    editada: boolean;
    imagem: boolean;
  } | null;
  /** Outro relatorio desta mesma mensagem ja confirmado (a leitura de antes da edicao). */
  jaConfirmadoAntes: { id: string; em: string } | null;
  linhas: LinhaDaRevisao[];
  /** Os lancamentos que este relatorio gerou, quando confirmado. */
  lancados: LancamentoDoRelatorio[];
  /** Onde ele esta na fila dos a confirmar; `null` quando ja foi revisado. */
  fila: {
    posicao: number;
    total: number;
    anteriorId: string | null;
    proximoId: string | null;
  } | null;
};

/** Um lancamento gravado pela confirmacao, como a tela do relatorio confirmado o mostra. */
export type LancamentoDoRelatorio = {
  id: string;
  nome: string;
  local: string;
  horario: string;
  excecao: string | null;
  /** Acrescentado na revisao: nao veio de registro extraido nenhum. */
  acrescentado: boolean;
};

/** As listas que o formulario oferece. */
export type OpcoesDaRevisao = {
  postos: PostoDoLancamento[];
  locais: LocalDoPosto[];
  tipos: TipoDoLancamento[];
};

export type RevisaoState = {
  status: "idle" | "success" | "error";
  mensagem?: string;
  /** Erro por linha (a `chave`) e por campo do cabecalho. */
  erros?: { linhas?: Record<string, string>; data?: string; postoId?: string };
  conflitos?: string[];
  /** Para onde ir depois de decidir: o proximo da fila, ou a fila. */
  destino?: string;
  versao?: number;
};

export const estadoInicialRevisao: RevisaoState = { status: "idle" };
