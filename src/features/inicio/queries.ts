import "server-only";

import { and, count, eq, isNull, lte, min, sql } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import {
  apontamentos,
  funcionarios,
  preenchimentoDias,
  preenchimentoLinhas,
  relatoriosEfetivo,
} from "@/db/schema";
import type { CompetenciaResumo } from "@/features/competencias/types";

/**
 * As contagens do Inicio que nao tinham leitura pronta. Cada uma e uma
 * consulta so: o painel e aberto varias vezes por dia, e as listas de onde
 * elas vem buscam tambem a pagina inteira.
 */

/** Relatorios do WhatsApp a confirmar, e o dia do mais antigo. */
export async function resumoDaRevisao() {
  await connection();

  const [linha] = await db
    .select({ total: count(), maisAntigo: min(relatoriosEfetivo.data) })
    .from(relatoriosEfetivo)
    .where(eq(relatoriosEfetivo.status, "a_confirmar"));

  return { total: linha?.total ?? 0, maisAntigo: linha?.maisAntigo ?? null };
}

/** Quem esta sem escala — a mesma conta do "Sem escala" da lista de funcionarios. */
export async function contarSemEscala() {
  await connection();

  const [linha] = await db
    .select({ total: count() })
    .from(funcionarios)
    .where(isNull(funcionarios.escalaId));

  return linha?.total ?? 0;
}

/**
 * O andamento do fechamento: quantos ativos ja tem apontamento na competencia
 * e quantos ainda nao — a mesma conta do topo da lista de apontamentos.
 */
export async function andamentoDosApontamentos(competencia: CompetenciaResumo) {
  await connection();

  const [linha] = await db
    .select({
      apontados: count(apontamentos.id),
      pendentes: count(
        sql`case when ${funcionarios.ativo} and ${apontamentos.id} is null then 1 end`,
      ),
    })
    .from(funcionarios)
    .leftJoin(
      apontamentos,
      and(
        eq(apontamentos.funcionarioId, funcionarios.id),
        eq(apontamentos.competenciaId, competencia.id),
      ),
    );

  return { apontados: linha?.apontados ?? 0, pendentes: linha?.pendentes ?? 0 };
}

/**
 * Quanto da escala ja foi preenchido ate `ate`: dias com registro sobre o
 * total de dias que as pessoas escaladas teriam a preencher. E a medida do
 * "mes preenchido" — o que falta e o que ainda pede decisao.
 */
export async function andamentoDaEscala(competencia: CompetenciaResumo, ate: string) {
  await connection();

  if (ate < competencia.dataInicio) {
    return { preenchidos: 0, esperados: 0 };
  }

  const fim = ate > competencia.dataFim ? competencia.dataFim : ate;
  // A celula de um dia fora do periodo da linha (gravada antes de a pessoa
  // sair, por exemplo) nao conta: o dia ja nao e dela.
  const dentroDoPeriodoDaLinha = sql`${preenchimentoDias.data} between coalesce(${preenchimentoLinhas.inicio}, ${preenchimentoDias.data}) and coalesce(${preenchimentoLinhas.fim}, ${preenchimentoDias.data})`;

  const [[linhas], [preenchidos]] = await Promise.all([
    // Cada linha espera so os dias do proprio periodo: quem entrou no dia 5 nao
    // deve os quatro primeiros, e a vaga encerrada nao deve os seguintes.
    db
      .select({
        total: sql<number>`cast(coalesce(sum(greatest(0,
          least(coalesce(${preenchimentoLinhas.fim}, ${fim}::date), ${fim}::date)
          - greatest(coalesce(${preenchimentoLinhas.inicio}, ${competencia.dataInicio}::date), ${competencia.dataInicio}::date)
          + 1)), 0) as int)`,
      })
      .from(preenchimentoLinhas)
      .where(eq(preenchimentoLinhas.competenciaId, competencia.id)),
    db
      .select({ total: count() })
      .from(preenchimentoDias)
      .innerJoin(preenchimentoLinhas, eq(preenchimentoLinhas.id, preenchimentoDias.linhaId))
      .where(
        and(
          eq(preenchimentoLinhas.competenciaId, competencia.id),
          lte(preenchimentoDias.data, fim),
          dentroDoPeriodoDaLinha,
        ),
      ),
  ]);

  return { preenchidos: preenchidos?.total ?? 0, esperados: linhas?.total ?? 0 };
}
