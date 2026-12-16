import "server-only";

import { asc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { cache } from "react";

import { db } from "@/db";
import { eventos } from "@/db/schema";

import { idEventoSchema, SITUACOES_DOS_EVENTOS } from "./schema";
import type { EventoDaGrade, EventoResumo, ListaDeEventos, PadraoDaNatureza } from "./types";

/**
 * Leituras do catalogo de eventos: chamadas por Server Components, nunca pelo
 * client.
 *
 * `connection()` interrompe o prerender: sem ele o Next resolveria a query no
 * build e a pagina serviria dados congelados.
 *
 * Nenhuma consulta aqui filtra por competencia: evento e cadastro, e nao dado
 * datado — "F" nao muda de significado ao virar o periodo.
 */

const colunas = {
  id: eventos.id,
  codigo: eventos.codigo,
  rotulo: eventos.rotulo,
  descricao: eventos.descricao,
  natureza: eventos.natureza,
  cor: eventos.cor,
  exigeHorario: eventos.exigeHorario,
  exigePessoa: eventos.exigePessoa,
  exigeDestino: eventos.exigeDestino,
  exigeDiaTrabalhado: eventos.exigeDiaTrabalhado,
  padrao: eventos.padrao,
  ativo: eventos.ativo,
};

/**
 * O catalogo para a lista, recortado pela situacao, e o padrao de cada natureza.
 *
 * Le tudo e recorta em memoria, sem paginacao nem busca: o vocabulario de uma
 * operacao tem dezenas de siglas, e quem cadastra precisa ver todas de uma vez
 * para nao inventar a segunda sigla da mesma coisa. Ler tudo e tambem o que da
 * o padrao de cada natureza sem consulta a mais — ele vale entre os ativos,
 * qualquer que seja o recorte na tela.
 */
export async function listarEventos(
  situacao: (typeof SITUACOES_DOS_EVENTOS)[number],
): Promise<ListaDeEventos> {
  await connection();

  const todos = await db.select(colunas).from(eventos).orderBy(asc(eventos.codigo));

  const padroes: Partial<Record<EventoResumo["natureza"], PadraoDaNatureza>> = {};

  for (const evento of todos) {
    if (evento.ativo && evento.padrao) {
      padroes[evento.natureza] = { id: evento.id, codigo: evento.codigo, rotulo: evento.rotulo };
    }
  }

  const visiveis = todos.filter((evento) =>
    situacao === "todos" ? true : evento.ativo === (situacao === "ativos"),
  );

  return { eventos: visiveis, foraPelaSituacao: todos.length - visiveis.length, padroes };
}

/**
 * Os eventos que a grade oferece — so os ativos, so o que a celula precisa.
 *
 * Memoizada com `cache()` porque a pagina da grade a consulta uma vez para o
 * cabecalho, uma para a legenda e uma por bloco desenhado; sao dezenas de
 * linhas lidas uma vez por requisicao.
 */
export const listarEventosAtivos = cache(async (): Promise<EventoDaGrade[]> => {
  await connection();

  return db
    .select({
      id: eventos.id,
      codigo: eventos.codigo,
      rotulo: eventos.rotulo,
      natureza: eventos.natureza,
      cor: eventos.cor,
      exigeHorario: eventos.exigeHorario,
      exigePessoa: eventos.exigePessoa,
      exigeDestino: eventos.exigeDestino,
      exigeDiaTrabalhado: eventos.exigeDiaTrabalhado,
    })
    .from(eventos)
    .where(eq(eventos.ativo, true))
    .orderBy(asc(eventos.codigo));
});

/** `null` para id inexistente — e tambem para id que nem uuid e. */
export async function obterEvento(id: string): Promise<EventoResumo | null> {
  await connection();

  // Sem essa validacao, um id fora do formato uuid faria o Postgres lancar erro
  // de cast em vez de simplesmente nao encontrar nada.
  const idValido = idEventoSchema.safeParse(id);

  if (!idValido.success) {
    return null;
  }

  const [linha] = await db.select(colunas).from(eventos).where(eq(eventos.id, idValido.data));

  return linha ?? null;
}
