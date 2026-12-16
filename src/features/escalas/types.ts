import type { ExcecaoDoCiclo } from "./jornada";
import type { JornadaDoDiaInput, SalvarEscalaInput, SITUACOES_DA_LISTA } from "./schema";

/**
 * Contratos compartilhados entre as Server Actions e os formularios.
 *
 * Vivem fora de `actions.ts` porque um arquivo "use server" so pode exportar
 * funcoes async: exportar um tipo/constante de la quebra o build.
 */

/** Escala como as telas a enxergam — a regra da jornada e o ciclo. */
export type EscalaResumo = {
  id: string;
  nome: string;
  descricao: string | null;
  /** `HH:MM`, normalizado na leitura: o Postgres devolve `HH:MM:SS`. */
  entrada: string;
  saida: string;
  /** O tamanho do ciclo e as posicoes de folga dentro dele. */
  diasCiclo: number;
  folgas: number[];
  intrajornadaMinutos: number;
  marcacoesEsperadas: number;
  horasExtrasMinutos: number;
  /** Vem da coluna gerada: a apuracao le, e nenhuma tela mostra. */
  viradaTurno: boolean;
  ativa: boolean;
  /** Funcionarios ativos com esta escala atribuida. */
  emUso: number;
  /**
   * Dias do ciclo que nao seguem o padrao, do primeiro ao ultimo. Vazio na
   * escala em que todo dia trabalhado e igual.
   */
  excecoes: ExcecaoDoCiclo[];
};

/**
 * Estado do formulario unico da escala (cadastro e edicao). Os erros dos dias
 * vem por dia (`errosDosDias[5].saida`), porque o editor do ciclo mostra um dia
 * por vez e a mensagem precisa cair no dia certo.
 */
export type SalvarEscalaState = {
  status: "idle" | "success" | "error";
  mensagem?: string;
  erros?: Partial<Record<keyof SalvarEscalaInput, string[]>>;
  errosDosDias?: Record<number, Partial<Record<keyof JornadaDoDiaInput, string[]>>>;
};

export const estadoInicialSalvarEscala: SalvarEscalaState = { status: "idle" };

export type SituacaoState = { status: "idle" | "success" | "error"; mensagem?: string };

export const estadoInicialSituacao: SituacaoState = { status: "idle" };

export type SituacaoDaLista = (typeof SITUACOES_DA_LISTA)[number];

/**
 * A escala como o campo de escolha de outra feature a mostra: so as ativas, so
 * o que o campo precisa. Mora aqui, e nao no modulo que consome, porque quem
 * produz a lista e `listarEscalasAtivas()` — o contrario faria escalas depender
 * de quem por acaso a le.
 */
export type EscalaParaAtribuicao = {
  id: string;
  nome: string;
  /** `HH:MM`, normalizado na leitura: o Postgres devolve `HH:MM:SS`. */
  entrada: string;
  saida: string;
  diasCiclo: number;
  folgas: number[];
  intrajornadaMinutos: number;
  marcacoesEsperadas: number;
  horasExtrasMinutos: number;
  /**
   * Os dias do ciclo que fogem do padrao. Vem junto porque a vigencia do posto
   * desenha o previsto com eles (a sexta de 8h num 5x2 de 9h), e a previa da
   * vigencia precisa da mesma conta da grade.
   */
  excecoes: ExcecaoDoCiclo[];
};

/** Quantas escalas cabem em uma pagina da lista. */
export const ESCALAS_POR_PAGINA = 50;

/** Uma pagina da lista: as linhas e o que a navegacao precisa saber. */
export type PaginaDeEscalas = {
  escalas: EscalaResumo[];
  /** Total que atende ao filtro, e nao o tamanho desta pagina. */
  total: number;
  pagina: number;
  paginas: number;
  /** Quantas ficaram fora so pelo filtro de situacao, para o aviso da lista. */
  foraPelaSituacao: number;
};

/** Rota da area de escalas. */
export const ROTA_ESCALAS = "/escalas";

/** A area do portal a que este modulo pertence. */
export const AREA_ESCALAS = "escalas" as const;
