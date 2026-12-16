import type { EventoCor, FuncaoTurma } from "@/db/schema";
import { formatarData } from "@/features/competencias/periodo";
import {
  duracaoEmMinutos,
  ehDiaTrabalhado,
  jornadaLiquidaEmMinutos,
  regraDoDia,
  rotuloDoCiclo,
  type Ciclo,
  type JornadaDoDia,
} from "@/features/escalas/jornada";
import type { EscalaParaAtribuicao } from "@/features/escalas/types";

import type { PrevistoDoDia } from "./types";

/**
 * O previsto da grade: o que o **contrato do posto** exige em cada dia.
 *
 * Modulo puro (so `import type` do schema, apagado na compilacao), consumido
 * pela DAL e pelas telas.
 *
 * O contrato e da **funcao**, e nao da escala atribuida a quem cobre o posto:
 * se a Zeladoria exige a escala "5x2 9h", o previsto dela e esse seja quem for
 * que a cubra neste mes. A pessoa alocada muda; a exigencia do posto, nao.
 *
 * A exigencia **aponta para uma escala cadastrada** (`funcao_ciclos.escala_id`)
 * em vez de declarar um ciclo proprio: e a escala que sabe o intervalo, as
 * marcacoes esperadas e o dia do ciclo que foge do padrao (a sexta de 8h num
 * 5x2 de 9h). Uma configuracao paralela na vigencia repetia o horario e perdia
 * justamente essas excecoes — e o previsto cobrava 10h todo dia.
 *
 * Duas coisas se somam a isso:
 *
 * - **vigencia**: a exigencia muda no meio do periodo ("12x36 ate 27/08, 4x2 a
 *   partir de 28/08"), entao a funcao guarda uma escala por data de inicio;
 * - **turma**: o mesmo posto tem escala e contraescala, cada uma com as
 *   proprias vigencias, e cada pessoa segue uma das duas.
 */

/** A escala cadastrada inteira, como a vigencia a usa. */
export type EscalaDaVigencia = EscalaParaAtribuicao;

/** Uma escala exigida a partir de uma data. */
export type VigenciaDoCiclo = {
  id: string;
  turma: FuncaoTurma;
  /** `null` = vale desde sempre, ate a proxima vigencia desta turma comecar. */
  vigenciaInicio: string | null;
  /** Onde a posicao 1 cai. `null` = no inicio da vigencia. */
  inicioCiclo: string | null;
  /**
   * A escala exigida. `null` = "sem escala definida": a vigencia continua
   * valendo (encerra a anterior), mas os dias dela ficam sem previsto.
   */
  escala: EscalaDaVigencia | null;
  /**
   * O ciclo e o horario que a vigencia declarava antes de apontar para uma
   * escala ("5x2 · 07:00-17:00"), so enquanto ela esta sem escala. E so
   * referencia para quem escolhe: nada no previsto o le.
   */
  anterior: string | null;
};

/**
 * A ordem em que as vigencias de uma turma se leem: a inicial primeiro, depois
 * por data de inicio.
 *
 * A comparacao trata `null` como "antes de tudo" — e o que "desde sempre"
 * significa. Ordenar aqui, e nao so no SQL, e o que permite `vigenciaDoDia()`
 * confiar na ordem venha a lista de onde vier.
 */
export function ordenarVigencias(vigencias: readonly VigenciaDoCiclo[]): VigenciaDoCiclo[] {
  return [...vigencias].sort((a, b) =>
    (a.vigenciaInicio ?? "").localeCompare(b.vigenciaInicio ?? ""),
  );
}

/**
 * Qual vigencia vale naquele dia — a ultima que ja tinha comecado.
 *
 * `null` quando nenhuma comecou ainda: o dia fica sem previsto, e nao herda a
 * configuracao seguinte. Uma escala que passa a valer em 28/08 nao diz nada
 * sobre o dia 21 — inventar que dizia seria escrever no passado do posto.
 */
export function vigenciaDoDia(
  data: string,
  vigencias: readonly VigenciaDoCiclo[],
): VigenciaDoCiclo | null {
  let vigente: VigenciaDoCiclo | null = null;

  for (const vigencia of ordenarVigencias(vigencias)) {
    if (vigencia.vigenciaInicio === null || vigencia.vigenciaInicio <= data) {
      vigente = vigencia;
    }
  }

  return vigente;
}

/**
 * Onde a **posicao 1** do ciclo cai, para uma vigencia.
 *
 * Tres origens, nesta ordem: a ancora declarada, o inicio da vigencia e — so
 * quando a vigencia e a inicial, sem data — o primeiro dia do periodo. A ancora
 * explicita existe porque a troca de contrato costuma cair no meio da semana: um
 * 5x2 que passa a valer numa quarta continua ancorando na segunda.
 */
export function ancoraDaVigencia(vigencia: VigenciaDoCiclo, primeiroDiaDoPeriodo: string) {
  return vigencia.inicioCiclo ?? vigencia.vigenciaInicio ?? primeiroDiaDoPeriodo;
}

/**
 * Se o contrato preve trabalho naquele dia, dada a ancora do ciclo. Vigencia
 * sem escala nao preve nada — nem trabalho, nem folga.
 *
 * O padrao vale **para tras** tambem: o dia anterior a ancora e a ultima
 * posicao do ciclo, e nao um dia sem regra. E o que faz um 5x2 ancorado na
 * segunda ja mostrar o sabado e o domingo anteriores como folga.
 */
export function preveTrabalho(data: string, ancora: string, vigencia: VigenciaDoCiclo) {
  return vigencia.escala ? ehDiaTrabalhado(data, ancora, vigencia.escala) : false;
}

/**
 * A jornada que o contrato exige no dia: a da escala, ou a do dia de excecao
 * dela (`regraDoDia()`, a mesma conta da apuracao do ponto). `null` na folga e
 * quando nao ha vigencia com escala.
 */
export function jornadaDoContrato(
  data: string,
  vigencias: readonly VigenciaDoCiclo[],
  primeiroDia: string,
): JornadaDoDia | null {
  const vigencia = vigenciaDoDia(data, vigencias);

  if (!vigencia?.escala) {
    return null;
  }

  return regraDoDia(
    data,
    ancoraDaVigencia(vigencia, primeiroDia),
    vigencia.escala,
    vigencia.escala.excecoes,
  );
}

/**
 * Como o ciclo se chama.
 *
 * Um ciclo de 2 dias com uma folga e o que `escalas` chama de "1x1" — e o que a
 * operacao chama de **12x36**, porque o que ela conta ali sao horas, e nao dias.
 * Os dois numeros saem da propria jornada (12 trabalhadas, 36 ate a proxima
 * entrada), entao nao e apelido inventado.
 */
function rotuloDoPadrao(ciclo: Ciclo & { entrada: string; saida: string }) {
  const horas = duracaoEmMinutos(ciclo.entrada, ciclo.saida) / 60;
  const umDiaSim = ciclo.diasCiclo === 2 && ciclo.folgas.length === 1;

  return umDiaSim && Number.isInteger(horas) ? `${horas}x${48 - horas}` : rotuloDoCiclo(ciclo);
}

/** "4x2 · 06:00-18:00" — o padrao de uma escala em uma linha. */
export function detalheDaEscala(escala: Ciclo & { entrada: string; saida: string }) {
  return `${rotuloDoPadrao(escala)} · ${escala.entrada}-${escala.saida}`;
}

/** O nome da escala exigida, ou "Sem escala". */
export function rotuloDaVigencia(vigencia: VigenciaDoCiclo) {
  return vigencia.escala ? vigencia.escala.nome : "Sem escala";
}

/**
 * O contrato de uma turma inteiro, numa linha:
 * `12x36 Diurno → 4x2 Diurno desde 28/08`.
 *
 * Uma vigencia so sai sem data — dizer "desde sempre" ao lado de toda funcao que
 * nunca trocou de escala seria ruido em quase toda a tela.
 */
export function rotuloDasVigencias(vigencias: readonly VigenciaDoCiclo[]) {
  const ordenadas = ordenarVigencias(vigencias);

  if (ordenadas.length === 0) {
    return null;
  }

  return ordenadas
    .map((vigencia) =>
      vigencia.vigenciaInicio
        ? `${rotuloDaVigencia(vigencia)} desde ${formatarData(vigencia.vigenciaInicio)}`
        : rotuloDaVigencia(vigencia),
    )
    .join(" → ");
}

/** O que o contrato de uma turma diz de um dia, sem sigla: so trabalho ou folga. */
export type DiaDaTurma = {
  data: string;
  /** A vigencia que vale no dia. `null` antes da primeira: o dia fica sem previsto. */
  vigencia: VigenciaDoCiclo | null;
  /** A jornada do dia (excecao da escala incluida). `null` na folga e sem escala. */
  jornada: JornadaDoDia | null;
  trabalho: boolean;
};

/**
 * Os dias de uma turma num intervalo — a mesma conta de `derivarPrevisto()`,
 * sem as siglas. E o que o cadastro do posto desenha para o contrato se ler em
 * dias ("trabalha 21, 23, 25...") e nao so em "12x36 desde 21/09".
 */
export function diasDaTurma(
  vigenciasDaTurma: readonly VigenciaDoCiclo[],
  dias: readonly string[],
  primeiroDia: string,
): DiaDaTurma[] {
  return dias.map((data) => {
    const vigencia = vigenciaDoDia(data, vigenciasDaTurma);
    const jornada = jornadaDoContrato(data, vigenciasDaTurma, primeiroDia);

    return { data, vigencia, jornada, trabalho: jornada !== null };
  });
}

/** Uma sigla que o previsto escreve, ja com a cor da celula. */
export type SiglaDoPrevisto = { codigo: string; cor: EventoCor };

/** As duas siglas que o previsto de uma funcao escreve. */
export type SiglasDoPrevisto = { trabalho: SiglaDoPrevisto; folga: SiglaDoPrevisto };

/**
 * As siglas do previsto de uma linha, e se ele carrega o horario da vigencia.
 *
 * A sigla propria da linha troca so a letra dos dias de trabalho: ciclo e
 * folgas continuam os da vigencia, e e assim que o noturno e o diurno do mesmo
 * turno se alternam juntos na mesma grade.
 *
 * O horario nao acompanha. A vigencia descreve o turno da **funcao** — o
 * 06:00-18:00 de uma portaria diurna —, e escreve-lo ao lado do `N` de quem
 * cobre a noite seria um previsto que se contradiz. Escolher a mesma sigla da
 * funcao nao e excecao: o horario volta.
 */
export function siglasDaLinha(
  daFuncao: SiglasDoPrevisto | null,
  propria: SiglaDoPrevisto | null,
): { siglas: SiglasDoPrevisto | null; horarioDaVigencia: boolean } {
  return {
    siglas: propria && daFuncao ? { ...daFuncao, trabalho: propria } : daFuncao,
    horarioDaVigencia: !propria || propria.codigo === daFuncao?.trabalho.codigo,
  };
}

/**
 * O previsto de uma linha, dia a dia — calculado, nunca gravado.
 *
 * Recebe so as vigencias da turma que a pessoa segue: escala e contraescala tem
 * ciclos proprios, e misturar as duas daria um previsto que ninguem cumpre.
 *
 * **A configuracao e consultada por dia**, e nao uma vez para o periodo: a
 * escala muda no meio da competencia, e e assim que "12x36 ate 27/08, 4x2 a
 * partir de 28/08" aparece na mesma faixa sem que nada seja reescrito.
 *
 * Dia anterior a primeira vigencia fica **sem** previsto, e nao herda a
 * seguinte: uma escala que passa a valer em 28/08 nao diz nada sobre o dia 21.
 * Sem as siglas cadastradas o resultado tambem e vazio, e a tela diz o que falta.
 *
 * Mora aqui, e nao na DAL, porque a aba Pessoas desenha o previsto da escolha
 * **antes** de gravar: uma segunda conta na tela divergiria desta no primeiro
 * detalhe, e a previa mostraria um mes que a grade nao vai mostrar.
 */
export function derivarPrevisto(
  vigenciasDaTurma: readonly VigenciaDoCiclo[],
  contexto: {
    dias: readonly string[];
    siglas: SiglasDoPrevisto | null;
    primeiroDia: string;
    /** `false` quando a linha escreve outra sigla: o horario da vigencia nao e o dela. */
    horarioDaVigencia: boolean;
    /**
     * O horario proprio da linha (o 18:00-06:00 do `N`), que vale quando o da
     * vigencia nao vale. `null` deixa o previsto sem horario, como antes.
     */
    horarioDaLinha?: { entrada: string; saida: string } | null;
    /** O periodo da linha dentro da competencia. Fora dele o dia nao tem previsto. */
    periodo?: PeriodoDaLinha;
  },
): Record<string, PrevistoDoDia> {
  const {
    dias,
    siglas,
    primeiroDia,
    horarioDaVigencia,
    horarioDaLinha = null,
    periodo = SEM_PERIODO,
  } = contexto;

  if (vigenciasDaTurma.length === 0 || !siglas) {
    return {};
  }

  const previsto: Record<string, PrevistoDoDia> = {};

  for (const data of dias) {
    const vigencia = vigenciaDoDia(data, vigenciasDaTurma);

    if (!vigencia?.escala || !dentroDoPeriodo(data, periodo)) {
      continue;
    }

    const jornada = jornadaDoContrato(data, vigenciasDaTurma, primeiroDia);

    if (!jornada) {
      previsto[data] = {
        eventoCodigo: siglas.folga.codigo,
        eventoCor: siglas.folga.cor,
        natureza: "folga",
        entrada: null,
        saida: null,
        minutos: null,
        marcacoes: 0,
      };
      continue;
    }

    const horario = horarioDaVigencia ? jornada : horarioDaLinha;

    previsto[data] = {
      eventoCodigo: siglas.trabalho.codigo,
      eventoCor: siglas.trabalho.cor,
      natureza: "trabalho",
      entrada: horario?.entrada ?? null,
      saida: horario?.saida ?? null,
      // O intervalo e o da escala; o horario proprio da linha nao declara um.
      minutos: horarioDaVigencia
        ? jornadaLiquidaEmMinutos(jornada.entrada, jornada.saida, jornada.intrajornadaMinutos)
        : horarioDaLinha
          ? duracaoEmMinutos(horarioDaLinha.entrada, horarioDaLinha.saida)
          : null,
      marcacoes: jornada.marcacoesEsperadas,
    };
  }

  return previsto;
}

/**
 * De quando ate quando a linha vale. `null` nas duas pontas = a competencia
 * inteira. Fora dele o dia nao tem previsto nem se preenche.
 */
/**
 * De quando ate quando a linha vale, dentro da competencia. `null` nas duas
 * pontas e o mes inteiro. E o que encerra a vaga sem efetivo no dia em que
 * alguem assume o posto, e o que abre a linha de quem chegou no meio do mes.
 */
export type PeriodoDaLinha = { inicio: string | null; fim: string | null };

export const SEM_PERIODO: PeriodoDaLinha = { inicio: null, fim: null };

export function dentroDoPeriodo(data: string, { inicio, fim }: PeriodoDaLinha) {
  return (inicio === null || data >= inicio) && (fim === null || data <= fim);
}

/** "a partir de 05/12", "até 04/12", "de 05/12 a 10/12" — `null` no mes inteiro. */
export function descreverPeriodo({ inicio, fim }: PeriodoDaLinha) {
  if (inicio && fim) {
    return `de ${formatarData(inicio)} a ${formatarData(fim)}`;
  }

  if (inicio) {
    return `a partir de ${formatarData(inicio)}`;
  }

  return fim ? `até ${formatarData(fim)}` : null;
}

/** Como cada turma se chama na tela. */
export const TURMAS: readonly { id: FuncaoTurma; rotulo: string }[] = [
  { id: "escala", rotulo: "Escala" },
  { id: "contraescala", rotulo: "Contraescala" },
];

export function rotuloDaTurma(turma: FuncaoTurma) {
  return TURMAS.find((atual) => atual.id === turma)?.rotulo ?? turma;
}
