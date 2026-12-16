import type { EfetivoComportamento } from "@/db/schema";

import { diasTrabalhadosPorTroca } from "./grade";
import { dentroDoPeriodo } from "./previsto";
import type { JanelaDoRelogio } from "./relogio";
import type { LinhaDaGrade } from "./types";

/**
 * O preenchimento automatico da grade: um dia do realizado passa a dizer
 * "trabalhou" quando **duas** coisas independentes concordam — o efetivo
 * confirmado (alguem disse que a pessoa estava no posto) e a batida do relogio
 * no turno daquele dia (o ponto diz que ela trabalhou). Uma so nao basta: o
 * efetivo e o que o lider mandou, e o relogio nao sabe de posto.
 *
 * Modulo puro (so `import type` do schema): decide dia a dia o que a DAL leu,
 * e quem grava e `lote.ts`. E a mesma decisao para a gravacao e para a tela
 * que lista o que ficou de fora — duas contas divergiriam no primeiro caso de
 * borda, como a previa e a gravacao da importacao.
 *
 * O que ele **nao** faz, de proposito:
 * - nunca escreve em dia que ja tem registro (nem desmarca nada): o dia lancado
 *   a mao vale mais, como no "Preencher varios dias";
 * - nunca decide excecao: falta, cobertura e troca pedem quem cobriu e para
 *   onde a pessoa foi, e isso e do modal do dia;
 * - nunca escolhe entre duas funcoes, nem cria linha na grade;
 * - nunca escreve sigla que nao seja a do previsto de trabalho daquele dia.
 */

/** O efetivo confirmado, como a DAL o le. */
export type EfetivoDoDia = {
  data: string;
  postoId: string;
  funcionarioId: string | null;
  freelancerId: string | null;
  /** `null` sem excecao. */
  comportamento: EfetivoComportamento | null;
};

/** Por que um efetivo confirmado nao virou dia trabalhado. */
export type MotivoDaPendencia =
  | "freelancer"
  | "excecao"
  | "fora_da_grade"
  | "mais_de_uma_funcao"
  | "sem_batida"
  | "previsto_nao_e_trabalho"
  | "sem_sigla";

export const ROTULO_DA_PENDENCIA: Record<MotivoDaPendencia, string> = {
  freelancer: "Freelancer não bate ponto — preencha no painel do dia",
  excecao: "Efetivo com exceção (falta, cobertura ou troca) — preencha no painel do dia",
  fora_da_grade: "Não está na grade deste posto",
  mais_de_uma_funcao: "Está em mais de uma função deste posto",
  sem_batida: "O relógio não tem batida neste dia",
  previsto_nao_e_trabalho: "O previsto do dia não é de trabalho (folga ou sem previsto)",
  sem_sigla: "A sigla do previsto não está no catálogo de eventos ativos",
};

export type DecisaoDoDia =
  | { tipo: "gravar"; linhaId: string; data: string; eventoId: string }
  /** O dia ja tem registro (ou e o dia trabalhado de uma troca): fica como esta. */
  | { tipo: "preenchido" }
  /** A data ainda nao foi coberta por um arquivo de ponto: decide-se na proxima carga. */
  | { tipo: "aguardando_ponto" }
  | { tipo: "pendencia"; motivo: MotivoDaPendencia };

/**
 * O que fazer com um efetivo confirmado. `linhas` sao as da mesma pessoa na
 * grade do posto do efetivo (zero, uma ou mais), e `idPorCodigo` casa a sigla
 * do previsto com o evento ativo (pelo `lower(codigo)`, como o indice unico).
 */
export function decidirDia({
  efetivo,
  linhas: todas,
  janela,
  idPorCodigo,
}: {
  efetivo: EfetivoDoDia;
  linhas: readonly LinhaDaGrade[];
  janela: JanelaDoRelogio | null;
  idPorCodigo: ReadonlyMap<string, string>;
}): DecisaoDoDia {
  const { data } = efetivo;
  // So a linha que vale no dia: quem entrou no posto no dia 5 nao tem o dia 3
  // nesta linha, e a linha encerrada nao responde pelos dias seguintes.
  const linhas = todas.filter((linha) => dentroDoPeriodo(data, linha.periodo));

  if (!efetivo.funcionarioId) {
    return { tipo: "pendencia", motivo: "freelancer" };
  }

  // O "simples" (dobra, folga trabalhada...) diz que a pessoa estava la; os
  // outros pedem detalhes que so o modal grava.
  if (efetivo.comportamento && efetivo.comportamento !== "simples") {
    return { tipo: "pendencia", motivo: "excecao" };
  }

  if (linhas.length === 0) {
    return { tipo: "pendencia", motivo: "fora_da_grade" };
  }

  if (linhas.length > 1) {
    return { tipo: "pendencia", motivo: "mais_de_uma_funcao" };
  }

  const [linha] = linhas;

  // O dia trabalhado de uma TE nao tem celula propria, mas ja esta contado.
  if (linha.realizado[data] || diasTrabalhadosPorTroca(Object.values(linha.realizado)).has(data)) {
    return { tipo: "preenchido" };
  }

  // Fora da janela, "sem batida" e "ainda nao importado" — mesma regra do sinal
  // da grade e da `janelaApurada()`.
  if (!janela || data < janela.inicio || data > janela.fim) {
    return { tipo: "aguardando_ponto" };
  }

  if (!linha.batidas?.[data]?.length) {
    return { tipo: "pendencia", motivo: "sem_batida" };
  }

  const previsto = linha.previsto[data];

  if (previsto?.natureza !== "trabalho") {
    return { tipo: "pendencia", motivo: "previsto_nao_e_trabalho" };
  }

  const eventoId = idPorCodigo.get(previsto.eventoCodigo.toLowerCase());

  return eventoId
    ? { tipo: "gravar", linhaId: linha.id, data, eventoId }
    : { tipo: "pendencia", motivo: "sem_sigla" };
}

/** O que uma execucao fez, para a mensagem de quem a disparou. */
export type ResultadoDoAutomatico = {
  /** Dias que entraram agora. */
  marcados: number;
  aguardandoPonto: number;
  pendencias: number;
};

/**
 * A frase que vai junto da mensagem da action que disparou (confirmar o
 * efetivo, importar o ponto). `null` quando nao ha o que dizer — a action
 * continua com a propria mensagem.
 */
export function resumoDoAutomatico({ marcados, pendencias }: ResultadoDoAutomatico) {
  const partes = [
    marcados > 0
      ? `${marcados} ${marcados === 1 ? "dia marcado como trabalhado" : "dias marcados como trabalhados"}`
      : null,
    pendencias > 0
      ? `${pendencias} ${pendencias === 1 ? "pendencia" : "pendencias"} em Preenchimento > Efetivo e ponto`
      : null,
  ].filter(Boolean);

  return partes.length > 0 ? `Escala: ${partes.join("; ")}.` : null;
}
