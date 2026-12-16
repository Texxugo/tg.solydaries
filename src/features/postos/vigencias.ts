import "server-only";

import { asc, inArray, sql } from "drizzle-orm";

import { db } from "@/db";
import { funcaoCiclos } from "@/db/schema";
import { formatarHora } from "@/features/escalas/jornada";
import { escalasPorId } from "@/features/escalas/queries";
import { detalheDaEscala, type VigenciaDoCiclo } from "@/features/preenchimento/previsto";

/** Uma vigencia, com a funcao a que pertence. */
export type VigenciaDaFuncao = VigenciaDoCiclo & { funcaoId: string };

/**
 * As vigencias de um conjunto de funcoes, cada uma com a escala cadastrada que
 * exige — padrao, folgas e excecoes —, agrupadas por funcao.
 *
 * E a leitura unica do contrato dos postos: a ficha do posto, a grade e as
 * regras de apontamento chamam esta mesma funcao, e por isso as tres derivam o
 * mesmo previsto. Duas consultas para todas as funcoes, e nao uma por funcao.
 * Ordenadas com a inicial primeiro (`nulls first`), a ordem que
 * `vigenciaDoDia()` espera.
 */
export async function vigenciasDasFuncoes(
  funcaoIds: readonly string[],
): Promise<Map<string, VigenciaDaFuncao[]>> {
  if (funcaoIds.length === 0) {
    return new Map();
  }

  const linhas = await db
    .select({
      id: funcaoCiclos.id,
      funcaoId: funcaoCiclos.funcaoId,
      turma: funcaoCiclos.turma,
      vigenciaInicio: funcaoCiclos.vigenciaInicio,
      inicioCiclo: funcaoCiclos.inicioCiclo,
      escalaId: funcaoCiclos.escalaId,
      diasCiclo: funcaoCiclos.diasCiclo,
      folgas: funcaoCiclos.folgas,
      entrada: funcaoCiclos.entrada,
      saida: funcaoCiclos.saida,
    })
    .from(funcaoCiclos)
    .where(inArray(funcaoCiclos.funcaoId, [...funcaoIds]))
    .orderBy(asc(funcaoCiclos.turma), sql`${funcaoCiclos.vigenciaInicio} asc nulls first`);

  const escalas = await escalasPorId(
    linhas.flatMap((linha) => (linha.escalaId ? [linha.escalaId] : [])),
  );

  return Map.groupBy(
    linhas.map((linha): VigenciaDaFuncao => ({
      id: linha.id,
      funcaoId: linha.funcaoId,
      turma: linha.turma,
      vigenciaInicio: linha.vigenciaInicio,
      inicioCiclo: linha.inicioCiclo,
      escala: linha.escalaId ? (escalas.get(linha.escalaId) ?? null) : null,
      // O ciclo proprio de antes das escalas cadastradas, so como referencia.
      anterior:
        !linha.escalaId && linha.diasCiclo && linha.entrada && linha.saida
          ? detalheDaEscala({
              diasCiclo: linha.diasCiclo,
              folgas: linha.folgas,
              entrada: formatarHora(linha.entrada),
              saida: formatarHora(linha.saida),
            })
          : null,
    })),
    (vigencia) => vigencia.funcaoId,
  );
}
