/**
 * Contratos compartilhados entre as Server Actions, a DAL e os componentes do
 * modulo de ocorrencias.
 *
 * Vivem fora de `actions.ts` porque um arquivo "use server" so pode exportar
 * funcoes async. Nenhum import do schema: este modulo e lido por componente
 * client.
 */

/** Rota da area. */
export const ROTA_OCORRENCIAS = "/ocorrencias";

/** A area do portal a que este modulo pertence. */
export const AREA_OCORRENCIAS = "ocorrencias" as const;

/** Sem competencia aberta nao ha periodo a que a ocorrencia possa pertencer. */
export const SEM_COMPETENCIA =
  "Nenhuma competencia aberta: abra a competencia do periodo para registrar ocorrencias.";

/** O assunto e uma linha do memorando ("Alteracao de Escala"). */
export const ASSUNTO_MINIMO = 3;
export const ASSUNTO_MAXIMO = 120;

/** A descricao do ocorrido: menos de dez letras nao descreve nada. */
export const DESCRICAO_MINIMA = 10;
export const DESCRICAO_MAXIMA = 5000;

/** Quantas ocorrencias cabem em uma pagina da lista. */
export const OCORRENCIAS_POR_PAGINA = 15;

/** Um print anexado, sem o conteudo — so o que a tela mostra. */
export type EvidenciaResumo = {
  id: string;
  nome: string;
  tipoMime: string;
  tamanho: number;
};

/** Uma ocorrencia como as telas a enxergam, com o posto ja resolvido. */
export type OcorrenciaResumo = {
  id: string;
  posto: { id: string; codigo: string; nome: string };
  /** `YYYY-MM-DD`. */
  data: string;
  assunto: string;
  descricao: string;
  evidencias: EvidenciaResumo[];
  /** Quem registrou; `null` quando a conta foi removida depois. */
  registradoPor: string | null;
  /** ISO 8601 — atravessa a fronteira servidor/cliente como texto. */
  criadoEm: string;
};

/**
 * O recorte pedido pela URL. Tudo passa pelo `filtrosOcorrenciasSchema` antes
 * de chegar aqui; `null` e "sem esse filtro".
 */
export type FiltrosDeOcorrencias = {
  busca: string;
  postoId: string | null;
  pagina: number;
};

/** Se ha algum recorte alem da competencia. A pagina nao conta. */
export function temFiltro(filtros: FiltrosDeOcorrencias) {
  return Boolean(filtros.busca || filtros.postoId);
}

/**
 * A URL da lista preservando os filtros — sem isso, virar a pagina descartaria
 * o recorte sem avisar. Filtro vazio e `?pagina=1` ficam de fora.
 */
export function hrefDasOcorrencias(filtros: FiltrosDeOcorrencias) {
  const parametros = new URLSearchParams();

  if (filtros.busca) {
    parametros.set("busca", filtros.busca);
  }

  if (filtros.postoId) {
    parametros.set("posto", filtros.postoId);
  }

  if (filtros.pagina > 1) {
    parametros.set("pagina", String(filtros.pagina));
  }

  const consulta = parametros.toString();

  return consulta ? `${ROTA_OCORRENCIAS}?${consulta}` : ROTA_OCORRENCIAS;
}

/** O link de uma evidencia — abre a imagem no navegador. */
export function hrefDaEvidencia(id: string) {
  return `${ROTA_OCORRENCIAS}/evidencias/${id}`;
}

/** O link do memorando em Word — gerado a cada download. */
export function hrefDoDocumento(ocorrenciaId: string) {
  return `${ROTA_OCORRENCIAS}/${ocorrenciaId}/documento`;
}

/** Uma pagina da lista e o que a navegacao precisa saber. */
export type PaginaDeOcorrencias = {
  ocorrencias: OcorrenciaResumo[];
  /** Total que atende ao filtro, e nao o tamanho desta pagina. */
  total: number;
  pagina: number;
  paginas: number;
};

/** Os campos do formulario, para os erros por campo. */
export type CampoDaOcorrencia = "postoId" | "data" | "assunto" | "descricao" | "evidencias";

export type SalvarOcorrenciaState = {
  status: "idle" | "success" | "error";
  mensagem?: string;
  erros?: Partial<Record<CampoDaOcorrencia, string[]>>;
  /** O id gravado — e com ele que o modal oferece o memorando recem-gerado. */
  ocorrenciaId?: string;
};

export const estadoInicialSalvarOcorrencia: SalvarOcorrenciaState = { status: "idle" };

export type ExcluirOcorrenciaState = {
  status: "idle" | "success" | "error";
  mensagem?: string;
};

export const estadoInicialExcluirOcorrencia: ExcluirOcorrenciaState = { status: "idle" };
