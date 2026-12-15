import type { TomDaSituacao } from "@/components/chip-situacao";
import type {
  MensagemEfetivoImagemStatus,
  MensagemEfetivoStatus,
  MensagemEfetivoTipo,
} from "@/db/schema";

/**
 * Contratos da coleta do efetivo pelo WhatsApp: rotas, rotulos e o estado dos
 * formularios. Fora de `actions.ts` pela regra do "use server".
 *
 * As telas ficam na area `efetivos` — a coleta e a primeira metade do
 * lancamento, e nao um modulo de trabalho a parte.
 */

export const ROTA_GRUPOS_EFETIVO = "/efetivos/grupos";

export function hrefDoGrupo(id: string) {
  return `${ROTA_GRUPOS_EFETIVO}/${id}`;
}

export function hrefDaImagemDaMensagem(mensagemId: string) {
  return `/efetivos/mensagens/${mensagemId}/imagem`;
}

export const TIPOS_DE_MENSAGEM: Record<MensagemEfetivoTipo, string> = {
  texto: "Texto",
  imagem: "Imagem",
  outro: "Outro",
};

export const STATUS_DA_MENSAGEM: Record<MensagemEfetivoStatus, string> = {
  pendente: "Pendente",
  em_extracao: "Em extração",
  extraida: "Extraída",
  ignorada: "Ignorada",
  erro: "Erro",
};

export const IDS_STATUS_DA_MENSAGEM = Object.keys(STATUS_DA_MENSAGEM) as [
  MensagemEfetivoStatus,
  ...MensagemEfetivoStatus[],
];

/**
 * Em que pe esta a leitura das mensagens de um dia do grupo. Sai do status das
 * mensagens do dia (e da ultima extracao), e nao de coluna: e o mesmo que o job
 * olha para decidir o que ler.
 */
export type EstadoDaLeitura = "sem_mensagens" | "aguardando" | "lendo" | "erro" | "lida";

export const LEITURAS: Record<EstadoDaLeitura, { rotulo: string; tom: TomDaSituacao }> = {
  sem_mensagens: { rotulo: "Sem mensagens", tom: "neutro" },
  aguardando: { rotulo: "Aguardando", tom: "aviso" },
  lendo: { rotulo: "Lendo", tom: "destaque" },
  erro: { rotulo: "Erro", tom: "perigo" },
  lida: { rotulo: "Lida", tom: "ok" },
};

/** Os chips de situacao da lista; "coletando" e o padrao e nao vai na URL. */
export const SITUACOES_DOS_GRUPOS = ["coletando", "desativados", "todos"] as const;
export type SituacaoDosGrupos = (typeof SITUACOES_DOS_GRUPOS)[number];

/** Um grupo cadastrado, como a lista o mostra. */
export type GrupoMonitorado = {
  id: string;
  grupoId: string;
  nome: string;
  posto: { id: string; codigo: string; nome: string } | null;
  ativo: boolean;
  observacoesExtracao: string | null;
  mensagens: number;
  /** Ja formatada no fuso do portal; `null` quando nada chegou ainda. */
  ultimaMensagem: string | null;
  /** Mensagens de hoje. */
  hoje: number;
  /** A leitura das mensagens de hoje. */
  leituraDeHoje: EstadoDaLeitura;
};

/** Um grupo que mandou mensagem e nao esta cadastrado. */
export type GrupoNaoCadastrado = {
  grupoId: string;
  nome: string | null;
  mensagens: number;
  primeiraMensagem: string;
  ultimaMensagem: string;
  oculto: boolean;
};

/** Uma mensagem coletada, pronta para a tela (datas ja formatadas). */
export type MensagemColetada = {
  id: string;
  messageId: string;
  remetenteNome: string | null;
  remetenteTelefone: string | null;
  tipo: MensagemEfetivoTipo;
  texto: string | null;
  textoOriginal: string | null;
  editada: string | null;
  imagemStatus: MensagemEfetivoImagemStatus | null;
  imagemErro: string | null;
  imagemTamanho: number | null;
  enviada: string;
  /** "07:12", a hora de envio no fuso do portal: a linha do tempo do dia. */
  hora: string;
  recebida: string;
  status: MensagemEfetivoStatus;
  /** O payload do webhook, indentado, para conferir o que a Z-API mandou. */
  payload: string;
};

/** Um dia do grupo: as mensagens, em ordem, e a leitura delas. */
export type DiaDoGrupo = {
  mensagens: MensagemColetada[];
  leitura: EstadoDaLeitura;
  /**
   * Quando o dia fica pronto para o job: a ultima mensagem mais a espera.
   * So enquanto ha mensagem aguardando leitura.
   */
  prontoAs: string | null;
};

export function hrefDoDiaDoGrupo(id: string, dia: string, hoje: string) {
  return dia === hoje ? hrefDoGrupo(id) : `${hrefDoGrupo(id)}?dia=${dia}`;
}

export const NOME_MAXIMO_DO_GRUPO = 120;
export const OBSERVACOES_MAXIMAS = 4000;

export type CamposDoGrupo = "grupoId" | "nome" | "postoId" | "observacoesExtracao";

export type GrupoState = {
  status: "idle" | "success" | "error";
  mensagem?: string;
  erros?: Partial<Record<CamposDoGrupo, string[]>>;
};

export const estadoInicialGrupo: GrupoState = { status: "idle" };

/** A resposta das actions de um gesto so (ocultar, baixar de novo). */
export type AcaoState = { status: "idle" | "success" | "error"; mensagem?: string };

export const estadoInicialAcao: AcaoState = { status: "idle" };
