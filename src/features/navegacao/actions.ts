"use server";

import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db";
import { funcionarios, postos } from "@/db/schema";
import { podeAcessar } from "@/features/acessos/areas";
import { exigirUsuario } from "@/features/auth/queries";

import type { ResultadoDaBusca } from "./types";

const POR_TIPO = 6;

const termoSchema = z.string().trim().min(2).max(80);

/**
 * A busca do Ctrl+K: funcionarios e postos pelo nome (ou matricula, ou codigo).
 * As telas do menu sao filtradas no proprio navegador, porque a lista ja esta
 * la; aqui entra so o que mora no banco.
 *
 * Cada tipo so e procurado por quem tem a area dele — o resultado e um link
 * para a tela, e a tela exigiria a area de qualquer jeito.
 */
export async function buscarNoPortal(termo: string): Promise<ResultadoDaBusca[]> {
  const usuario = await exigirUsuario();
  const lido = termoSchema.safeParse(termo);

  if (!lido.success) {
    return [];
  }

  // Sem o escape, buscar "%" traria a tabela inteira.
  const padrao = `%${lido.data.replace(/[\\%_]/g, (caractere) => `\\${caractere}`)}%`;

  const [pessoas, lugares] = await Promise.all([
    podeAcessar(usuario, "funcionarios")
      ? db
          .select({
            id: funcionarios.id,
            nome: funcionarios.nome,
            matricula: funcionarios.matricula,
          })
          .from(funcionarios)
          .where(
            and(
              eq(funcionarios.ativo, true),
              or(ilike(funcionarios.nome, padrao), ilike(funcionarios.matricula, padrao)),
            ),
          )
          .orderBy(asc(sql`lower(${funcionarios.nome})`))
          .limit(POR_TIPO)
      : Promise.resolve([]),
    podeAcessar(usuario, "postos")
      ? db
          .select({ id: postos.id, codigo: postos.codigo, nome: postos.nome })
          .from(postos)
          .where(
            and(
              eq(postos.ativo, true),
              or(ilike(postos.codigo, padrao), ilike(postos.nome, padrao)),
            ),
          )
          .orderBy(asc(postos.codigo))
          .limit(POR_TIPO)
      : Promise.resolve([]),
  ]);

  return [
    ...lugares.map((posto): ResultadoDaBusca => ({
      tipo: "posto",
      rotulo: `${posto.codigo} · ${posto.nome}`,
      detalhe: "Posto",
      href: `/postos/${posto.id}`,
    })),
    ...pessoas.map((pessoa): ResultadoDaBusca => ({
      tipo: "funcionario",
      rotulo: pessoa.nome,
      detalhe: pessoa.matricula ? `Funcionário · ${pessoa.matricula}` : "Funcionário",
      href: `/funcionarios/${pessoa.id}`,
    })),
  ];
}
