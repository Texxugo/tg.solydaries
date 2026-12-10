import "server-only";

import { and, asc, eq, gte, isNotNull, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  efetivos,
  efetivoTipos,
  freelancers,
  funcionarios,
  locais,
  postoContatos,
  postos,
} from "@/db/schema";
import { diaAnterior, hojeNoPortal } from "@/features/competencias/periodo";

import type { CatalogoDaExtracao, PessoaDoCatalogo } from "./prompt";

/**
 * O catalogo do portal que o Claude usa para casar nomes: postos, locais,
 * tipos de excecao e pessoas ativas, cada um numerado.
 *
 * O posto de cada pessoa e so uma dica ("prefira os do mesmo posto"): o
 * funcionario nao tem posto no cadastro. Ela sai do ultimo lancamento de
 * efetivo dos ultimos `DIAS_DA_DICA` dias e, sem lancamento, do grupo de
 * contato do posto (`posto_contatos`). A grade do preenchimento ficou de fora
 * de proposito: ela e da competencia, e o efetivo vale por data.
 */

const DIAS_DA_DICA = 90;

function recuar(data: string, dias: number) {
  let atual = data;

  for (let i = 0; i < dias; i += 1) {
    atual = diaAnterior(atual);
  }

  return atual;
}

export async function montarCatalogo(): Promise<CatalogoDaExtracao> {
  const desde = recuar(hojeNoPortal(), DIAS_DA_DICA);

  const [listaPostos, listaLocais, listaTipos, listaFuncionarios, listaFreelancers] =
    await Promise.all([
      db
        .select({ id: postos.id, codigo: postos.codigo, nome: postos.nome })
        .from(postos)
        .where(eq(postos.ativo, true))
        .orderBy(asc(postos.codigo)),
      db
        .select({ id: locais.id, nome: locais.nome })
        .from(locais)
        .where(eq(locais.ativo, true))
        .orderBy(asc(locais.nome)),
      db
        .select({
          id: efetivoTipos.id,
          rotulo: efetivoTipos.rotulo,
          comportamento: efetivoTipos.comportamento,
        })
        .from(efetivoTipos)
        .where(eq(efetivoTipos.ativo, true))
        .orderBy(asc(efetivoTipos.rotulo)),
      db
        .select({ id: funcionarios.id, nome: funcionarios.nome })
        .from(funcionarios)
        .where(eq(funcionarios.ativo, true))
        .orderBy(asc(funcionarios.nome), asc(funcionarios.id)),
      db
        .select({ id: freelancers.id, nome: freelancers.nome })
        .from(freelancers)
        .where(eq(freelancers.ativo, true))
        .orderBy(asc(freelancers.nome), asc(freelancers.id)),
    ]);

  // O ultimo posto de cada pessoa no efetivo (`distinct on` fica com a linha
  // mais recente de cada uma) e o grupo de contato, para quem nao tem lancamento.
  const [ultimosDeFuncionario, ultimosDeFreelancer, contatos] = await Promise.all([
    db
      .selectDistinctOn([efetivos.funcionarioId], {
        pessoa: efetivos.funcionarioId,
        postoId: efetivos.postoId,
      })
      .from(efetivos)
      .where(and(isNotNull(efetivos.funcionarioId), gte(efetivos.data, desde)))
      .orderBy(efetivos.funcionarioId, sql`${efetivos.data} desc`),
    db
      .selectDistinctOn([efetivos.freelancerId], {
        pessoa: efetivos.freelancerId,
        postoId: efetivos.postoId,
      })
      .from(efetivos)
      .where(and(isNotNull(efetivos.freelancerId), gte(efetivos.data, desde)))
      .orderBy(efetivos.freelancerId, sql`${efetivos.data} desc`),
    db
      .select({ pessoa: postoContatos.funcionarioId, postoId: postoContatos.postoId })
      .from(postoContatos),
  ]);

  const numerosDosPostos = new Map(listaPostos.map((posto, indice) => [posto.id, indice + 1]));
  const postoDeFuncionario = new Map<string, string>();

  for (const contato of contatos) {
    postoDeFuncionario.set(contato.pessoa, contato.postoId);
  }

  // O lancamento vale mais que o grupo de contato: e onde a pessoa esteve.
  for (const ultimo of ultimosDeFuncionario) {
    if (ultimo.pessoa) {
      postoDeFuncionario.set(ultimo.pessoa, ultimo.postoId);
    }
  }

  const postoDeFreelancer = new Map(
    ultimosDeFreelancer.flatMap((ultimo) =>
      ultimo.pessoa ? [[ultimo.pessoa, ultimo.postoId] as const] : [],
    ),
  );

  const numeroDoPosto = (postoId: string | undefined) =>
    postoId ? (numerosDosPostos.get(postoId) ?? null) : null;

  const pessoas: PessoaDoCatalogo[] = [
    ...listaFuncionarios.map((funcionario) => ({
      pessoa: `f:${funcionario.id}`,
      nome: funcionario.nome,
      postoNumero: numeroDoPosto(postoDeFuncionario.get(funcionario.id)),
    })),
    ...listaFreelancers.map((freelancer) => ({
      pessoa: `l:${freelancer.id}`,
      nome: freelancer.nome,
      postoNumero: numeroDoPosto(postoDeFreelancer.get(freelancer.id)),
    })),
  ].map((pessoa, indice) => ({ ...pessoa, numero: indice + 1 }));

  return {
    postos: listaPostos.map((posto, indice) => ({ ...posto, numero: indice + 1 })),
    locais: listaLocais.map((local, indice) => ({ ...local, numero: indice + 1 })),
    tipos: listaTipos.map((tipo, indice) => ({ ...tipo, numero: indice + 1 })),
    pessoas,
  };
}
