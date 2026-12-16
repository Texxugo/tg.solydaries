import "server-only";

import { and, asc, eq, gte, inArray, lte, or, sql } from "drizzle-orm";

import { db } from "@/db";
import { efetivoTipos, efetivos, eventos, freelancers, funcionarios, postos } from "@/db/schema";
import { competenciaEmVigor } from "@/features/competencias/queries";
import type { ColaboradorEscolhido } from "@/features/extras/colaborador";

import { decidirDia, resumoDoAutomatico, type ResultadoDoAutomatico } from "./automatico";
import { gravarDiasEmBranco } from "./lote";
import { obterGrade } from "./queries";
import type { GradeDoPosto, LinhaDaGrade, PlanoDoAutomatico } from "./types";

/**
 * O preenchimento automatico da grade pelo efetivo e pelo ponto: a leitura que
 * decide (e que a tela "Efetivo e ponto" mostra) e a gravacao que as actions
 * disparam. A regra de cada dia esta em `automatico.ts`.
 *
 * A grade de cada posto vem de `obterGrade()`, e nao de uma conta refeita aqui:
 * o previsto, a turma, a sigla propria da linha e as batidas ja atribuidas ao
 * turno (o 06:00 do noturno volta a vespera) sao os mesmos que a tela desenha —
 * mesma razao pela qual o "Preencher varios dias" tira o previsto dela.
 *
 * Datado como a grade: so a competencia em vigor, e o efetivo fora dela nao
 * entra.
 */

export type FiltroDoAutomatico = {
  /** Sem `de`/`ate`, a competencia inteira. */
  de?: string;
  ate?: string;
  /** Sem a lista, todos os postos com efetivo no intervalo. */
  postoIds?: string[];
  /**
   * Sem a lista, todas as pessoas. As actions do efetivo passam quem acabaram
   * de confirmar: a mensagem fala do que a pessoa fez, e nao repete a cada
   * lancamento a pendencia de outra pessoa do mesmo posto e dia.
   */
  pessoas?: ColaboradorEscolhido[];
  /**
   * A grade ja lida pela tela, para nao le-la de novo: a pagina do posto pede o
   * plano so daquele posto, com a mesma leitura que desenha.
   */
  grade?: GradeDoPosto;
};

/** O efetivo de uma destas pessoas, pela coluna de cada origem. */
function daPessoa(pessoas: readonly ColaboradorEscolhido[]) {
  const ids = (tipo: ColaboradorEscolhido["tipo"]) =>
    pessoas.flatMap((pessoa) => (pessoa.tipo === tipo ? [pessoa.id] : []));
  const [doFuncionario, doFreelancer] = [ids("funcionario"), ids("freelancer")];

  return or(
    doFuncionario.length ? inArray(efetivos.funcionarioId, doFuncionario) : undefined,
    doFreelancer.length ? inArray(efetivos.freelancerId, doFreelancer) : undefined,
  );
}

const PLANO_VAZIO: PlanoDoAutomatico = {
  novos: [],
  preenchidos: 0,
  aguardandoPonto: 0,
  pendencias: [],
};

/**
 * O que o preenchimento automatico gravaria agora e o que ficaria de fora.
 * `null` sem competencia em vigor ("nao ha o que mostrar", como em toda tela
 * datada).
 */
export async function planejarPeloEfetivoEPonto(
  filtro: FiltroDoAutomatico = {},
): Promise<PlanoDoAutomatico | null> {
  const vigor = await competenciaEmVigor();

  if (!vigor) {
    return null;
  }

  const { dataInicio, dataFim } = vigor.competencia;
  const de = filtro.de && filtro.de > dataInicio ? filtro.de : dataInicio;
  const ate = filtro.ate && filtro.ate < dataFim ? filtro.ate : dataFim;

  if (de > ate || filtro.postoIds?.length === 0 || filtro.pessoas?.length === 0) {
    return PLANO_VAZIO;
  }

  const [lidos, ativos] = await Promise.all([
    db
      .select({
        data: efetivos.data,
        postoId: efetivos.postoId,
        postoCodigo: postos.codigo,
        postoNome: postos.nome,
        funcionarioId: efetivos.funcionarioId,
        freelancerId: efetivos.freelancerId,
        pessoa: sql<string>`coalesce(${funcionarios.nome}, ${freelancers.nome}, '')`,
        comportamento: efetivoTipos.comportamento,
      })
      .from(efetivos)
      .innerJoin(postos, eq(postos.id, efetivos.postoId))
      .leftJoin(efetivoTipos, eq(efetivoTipos.id, efetivos.tipoId))
      .leftJoin(funcionarios, eq(funcionarios.id, efetivos.funcionarioId))
      .leftJoin(freelancers, eq(freelancers.id, efetivos.freelancerId))
      .where(
        and(
          gte(efetivos.data, de),
          lte(efetivos.data, ate),
          filtro.postoIds ? inArray(efetivos.postoId, filtro.postoIds) : undefined,
          filtro.pessoas ? daPessoa(filtro.pessoas) : undefined,
        ),
      )
      .orderBy(
        asc(efetivos.data),
        asc(postos.codigo),
        asc(sql`lower(coalesce(${funcionarios.nome}, ${freelancers.nome}))`),
      ),
    db
      .select({ id: eventos.id, codigo: eventos.codigo })
      .from(eventos)
      .where(eq(eventos.ativo, true)),
  ]);

  if (lidos.length === 0) {
    return PLANO_VAZIO;
  }

  // A sigla do previsto e o codigo; o dia grava o id. O indice unico de
  // `eventos` e por `lower(codigo)`, e e por ele que se casa.
  const idPorCodigo = new Map(ativos.map((evento) => [evento.codigo.toLowerCase(), evento.id]));
  const plano: PlanoDoAutomatico = { ...PLANO_VAZIO, novos: [], pendencias: [] };
  // A mesma pessoa duas vezes no mesmo posto e dia (duas entradas) e um dia so.
  const jaDecididos = new Set<string>();

  // Um posto de cada vez: cada grade sao algumas consultas, e em paralelo os
  // trinta postos tomariam o pool inteiro de conexoes.
  for (const [postoId, doPosto] of Map.groupBy(lidos, (efetivo) => efetivo.postoId)) {
    const grade = filtro.grade?.posto.id === postoId ? filtro.grade : await obterGrade(postoId);

    if (!grade) {
      continue;
    }

    const linhasPorFuncionario = new Map<string, LinhaDaGrade[]>();

    for (const linha of grade.grupos.flatMap((grupo) => grupo.linhas)) {
      if (linha.funcionarioId) {
        linhasPorFuncionario.set(linha.funcionarioId, [
          ...(linhasPorFuncionario.get(linha.funcionarioId) ?? []),
          linha,
        ]);
      }
    }

    for (const efetivo of doPosto) {
      const chave = `${efetivo.funcionarioId ?? efetivo.freelancerId}:${efetivo.data}`;

      if (jaDecididos.has(`${postoId}:${chave}`)) {
        continue;
      }

      jaDecididos.add(`${postoId}:${chave}`);

      const decisao = decidirDia({
        efetivo,
        linhas: efetivo.funcionarioId
          ? (linhasPorFuncionario.get(efetivo.funcionarioId) ?? [])
          : [],
        janela: grade.janelaDoRelogio,
        idPorCodigo,
      });

      switch (decisao.tipo) {
        case "gravar":
          plano.novos.push({
            linhaId: decisao.linhaId,
            data: decisao.data,
            eventoId: decisao.eventoId,
          });
          break;
        case "preenchido":
          plano.preenchidos += 1;
          break;
        case "aguardando_ponto":
          plano.aguardandoPonto += 1;
          break;
        case "pendencia":
          plano.pendencias.push({
            data: efetivo.data,
            postoId,
            postoCodigo: efetivo.postoCodigo,
            postoNome: efetivo.postoNome,
            pessoa: efetivo.pessoa,
            motivo: decisao.motivo,
          });
          break;
      }
    }
  }

  return plano;
}

/**
 * Grava o que `planejarPeloEfetivoEPonto()` decidiu. `usuarioId` e quem
 * disparou (confirmou o efetivo, importou o ponto, apertou o botao); o
 * historico do dia marca `automatico`.
 */
export async function preencherPeloEfetivoEPonto(
  filtro: FiltroDoAutomatico,
  usuarioId: string,
): Promise<ResultadoDoAutomatico> {
  const plano = await planejarPeloEfetivoEPonto(filtro);

  if (!plano) {
    return { marcados: 0, aguardandoPonto: 0, pendencias: 0 };
  }

  return {
    marcados: await gravarDiasEmBranco(plano.novos, { usuarioId, automatico: true }),
    aguardandoPonto: plano.aguardandoPonto,
    pendencias: plano.pendencias.length,
  };
}

/**
 * O preenchimento como efeito de outra gravacao (confirmar o efetivo, importar
 * o ponto): nunca lanca. A gravacao principal ja aconteceu, e uma falha aqui
 * nao pode desfaze-la nem esconde-la — vira uma frase na mensagem, e o botao da
 * tela "Efetivo e ponto" refaz a conta depois.
 */
export async function preencherComoEfeito(filtro: FiltroDoAutomatico, usuarioId: string) {
  try {
    return resumoDoAutomatico(await preencherPeloEfetivoEPonto(filtro, usuarioId));
  } catch (erro) {
    console.error("Falha no preenchimento automatico da escala", erro);
    return "A escala nao foi preenchida automaticamente; use Preenchimento > Efetivo e ponto.";
  }
}
