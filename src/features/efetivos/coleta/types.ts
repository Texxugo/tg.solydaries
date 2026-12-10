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
  em_extracao: "Em extracao",
  extraida: "Extraida",
  ignorada: "Ignorada",
  erro: "Erro",
};

export const IDS_STATUS_DA_MENSAGEM = Object.keys(STATUS_DA_MENSAGEM) as [
  MensagemEfetivoStatus,
  ...MensagemEfetivoStatus[],
];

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
  recebida: string;
  status: MensagemEfetivoStatus;
  /** O payload do webhook, indentado, para conferir o que a Z-API mandou. */
  payload: string;
};

export const MENSAGENS_POR_PAGINA = 20;

export type FiltrosDeMensagens = {
  /** `YYYY-MM-DD`, o dia de envio no fuso do portal. */
  data: string | null;
  status: MensagemEfetivoStatus | null;
  pagina: number;
};

export type PaginaDeMensagens = {
  mensagens: MensagemColetada[];
  total: number;
  pagina: number;
  paginas: number;
};

export function hrefDasMensagens(grupoId: string, filtros: FiltrosDeMensagens) {
  const parametros = new URLSearchParams();

  if (filtros.data) {
    parametros.set("data", filtros.data);
  }

  if (filtros.status) {
    parametros.set("status", filtros.status);
  }

  if (filtros.pagina > 1) {
    parametros.set("pagina", String(filtros.pagina));
  }

  const busca = parametros.toString();
  return busca ? `${hrefDoGrupo(grupoId)}?${busca}` : hrefDoGrupo(grupoId);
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
