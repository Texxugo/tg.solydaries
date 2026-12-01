import "server-only";

import { and, asc, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { ocorrenciaEvidencias, ocorrencias, postos, usuarios } from "@/db/schema";
import { competenciaEmVigor } from "@/features/competencias/queries";
import type { PostoParaEscolha } from "@/features/postos/types";

import type { DadosDoDocumento } from "./documento";
import { ehTipoDaEvidencia } from "./evidencias-regras";
import { idOcorrenciaSchema } from "./schema";
import {
  OCORRENCIAS_POR_PAGINA,
  type EvidenciaResumo,
  type FiltrosDeOcorrencias,
  type OcorrenciaResumo,
  type PaginaDeOcorrencias,
} from "./types";

/**
 * Leituras do modulo de ocorrencias: chamadas por Server Components e Route
 * Handlers, nunca pelo client.
 *
 * **Toda consulta filtra por `competenciaEmVigor()`**: a ocorrencia e dado
 * datado. `null` e "nao ha o que mostrar" — inclusive para a evidencia e o
 * memorando pedidos pela URL, que so abrem se a ocorrencia estiver na
 * competencia em vigor, do mesmo jeito que a lista so a mostra la.
 */

/** O padrao do `ilike`, com `%` e `_` escapados — mesmo escape das outras buscas. */
function padraoDeBusca(busca: string) {
  const termo = busca.trim();

  return termo ? `%${termo.replace(/[\\%_]/g, (caractere) => `\\${caractere}`)}%` : null;
}

/**
 * O recorte da URL em SQL, sempre somado a competencia. A busca casa com tudo o
 * que a linha mostra: assunto, descricao, codigo e nome do posto e a data no
 * formato da tela.
 */
function filtroDaLista(competenciaId: string, filtros: FiltrosDeOcorrencias): SQL | undefined {
  const padrao = padraoDeBusca(filtros.busca);

  return and(
    eq(ocorrencias.competenciaId, competenciaId),
    filtros.postoId ? eq(ocorrencias.postoId, filtros.postoId) : undefined,
    padrao
      ? sql`(
          ${ocorrencias.assunto} ilike ${padrao}
          or ${ocorrencias.descricao} ilike ${padrao}
          or ${postos.codigo} ilike ${padrao}
          or ${postos.nome} ilike ${padrao}
          or to_char(${ocorrencias.data}, 'DD/MM/YYYY') ilike ${padrao}
        )`
      : undefined,
  );
}

const colunas = {
  id: ocorrencias.id,
  data: ocorrencias.data,
  assunto: ocorrencias.assunto,
  descricao: ocorrencias.descricao,
  postoId: postos.id,
  postoCodigo: postos.codigo,
  postoNome: postos.nome,
  registradoPor: usuarios.nome,
  criadoEm: ocorrencias.criadoEm,
};

/** Completa as ocorrencias com as evidencias, numa consulta so — e sem o conteudo. */
async function completar(
  linhas: {
    id: string;
    data: string;
    assunto: string;
    descricao: string;
    postoId: string;
    postoCodigo: string;
    postoNome: string;
    registradoPor: string | null;
    criadoEm: Date;
  }[],
): Promise<OcorrenciaResumo[]> {
  if (linhas.length === 0) {
    return [];
  }

  const evidencias = await db
    .select({
      ocorrenciaId: ocorrenciaEvidencias.ocorrenciaId,
      id: ocorrenciaEvidencias.id,
      nome: ocorrenciaEvidencias.nome,
      tipoMime: ocorrenciaEvidencias.tipoMime,
      tamanho: ocorrenciaEvidencias.tamanho,
    })
    .from(ocorrenciaEvidencias)
    .where(
      inArray(
        ocorrenciaEvidencias.ocorrenciaId,
        linhas.map((linha) => linha.id),
      ),
    )
    .orderBy(asc(ocorrenciaEvidencias.ordem), asc(ocorrenciaEvidencias.criadoEm));

  const porOcorrencia = new Map<string, EvidenciaResumo[]>();

  for (const { ocorrenciaId, ...evidencia } of evidencias) {
    const lista = porOcorrencia.get(ocorrenciaId) ?? [];
    lista.push(evidencia);
    porOcorrencia.set(ocorrenciaId, lista);
  }

  return linhas.map((linha) => ({
    id: linha.id,
    posto: { id: linha.postoId, codigo: linha.postoCodigo, nome: linha.postoNome },
    data: linha.data,
    assunto: linha.assunto,
    descricao: linha.descricao,
    evidencias: porOcorrencia.get(linha.id) ?? [],
    registradoPor: linha.registradoPor,
    criadoEm: linha.criadoEm.toISOString(),
  }));
}

/** Uma pagina de ocorrencias da competencia em vigor, do dia mais recente para o mais antigo. */
export async function listarOcorrencias(
  filtros: FiltrosDeOcorrencias,
): Promise<PaginaDeOcorrencias> {
  await connection();

  const vigor = await competenciaEmVigor();

  if (!vigor) {
    return { ocorrencias: [], total: 0, pagina: 1, paginas: 1 };
  }

  const filtro = filtroDaLista(vigor.competencia.id, filtros);

  const [{ total }] = await db
    .select({ total: count() })
    .from(ocorrencias)
    .innerJoin(postos, eq(postos.id, ocorrencias.postoId))
    .where(filtro);

  const paginas = Math.max(1, Math.ceil(total / OCORRENCIAS_POR_PAGINA));
  // Link velho (`?pagina=99`) cai na ultima pagina, e nao numa tela vazia.
  const paginaAtual = Math.min(filtros.pagina, paginas);

  const linhas = await db
    .select(colunas)
    .from(ocorrencias)
    .innerJoin(postos, eq(postos.id, ocorrencias.postoId))
    .leftJoin(usuarios, eq(usuarios.id, ocorrencias.registradoPorId))
    .where(filtro)
    // `criado_em` desempata: duas do mesmo dia nao trocam de lugar entre paginas.
    .orderBy(desc(ocorrencias.data), desc(ocorrencias.criadoEm))
    .limit(OCORRENCIAS_POR_PAGINA)
    .offset((paginaAtual - 1) * OCORRENCIAS_POR_PAGINA);

  return { ocorrencias: await completar(linhas), total, pagina: paginaAtual, paginas };
}

/**
 * Os postos do filtro: os que tem ocorrencia na competencia, e nao os ativos —
 * mesmo criterio do filtro de extras. Posto sem ocorrencia so levaria a tela
 * vazia, e posto desativado depois de receber ocorrencias precisa continuar
 * filtravel.
 */
export async function listarPostosComOcorrencia(): Promise<PostoParaEscolha[]> {
  await connection();

  const vigor = await competenciaEmVigor();

  if (!vigor) {
    return [];
  }

  return db
    .selectDistinct({ id: postos.id, codigo: postos.codigo, nome: postos.nome })
    .from(ocorrencias)
    .innerJoin(postos, eq(postos.id, ocorrencias.postoId))
    .where(eq(ocorrencias.competenciaId, vigor.competencia.id))
    .orderBy(asc(postos.codigo));
}

/**
 * Uma evidencia para abrir no navegador. `null` para id invalido, inexistente
 * ou de ocorrencia fora da competencia em vigor.
 */
export async function abrirEvidencia(
  id: string,
): Promise<{ nome: string; tipoMime: string; conteudo: Uint8Array } | null> {
  await connection();

  const vigor = await competenciaEmVigor();
  const idValido = idOcorrenciaSchema.safeParse(id);

  if (!vigor || !idValido.success) {
    return null;
  }

  const [evidencia] = await db
    .select({
      nome: ocorrenciaEvidencias.nome,
      tipoMime: ocorrenciaEvidencias.tipoMime,
      conteudo: ocorrenciaEvidencias.conteudo,
    })
    .from(ocorrenciaEvidencias)
    .innerJoin(ocorrencias, eq(ocorrencias.id, ocorrenciaEvidencias.ocorrenciaId))
    .where(
      and(
        eq(ocorrenciaEvidencias.id, idValido.data),
        eq(ocorrencias.competenciaId, vigor.competencia.id),
      ),
    );

  return evidencia ?? null;
}

/**
 * Tudo o que o memorando precisa, com o conteudo das evidencias. `null` para
 * id invalido, inexistente ou fora da competencia em vigor.
 */
export async function dadosDoDocumento(id: string): Promise<DadosDoDocumento | null> {
  await connection();

  const vigor = await competenciaEmVigor();
  const idValido = idOcorrenciaSchema.safeParse(id);

  if (!vigor || !idValido.success) {
    return null;
  }

  const [ocorrencia] = await db
    .select({
      data: ocorrencias.data,
      assunto: ocorrencias.assunto,
      descricao: ocorrencias.descricao,
      postoCodigo: postos.codigo,
      postoNome: postos.nome,
      registradoPor: usuarios.nome,
      criadoEm: ocorrencias.criadoEm,
    })
    .from(ocorrencias)
    .innerJoin(postos, eq(postos.id, ocorrencias.postoId))
    .leftJoin(usuarios, eq(usuarios.id, ocorrencias.registradoPorId))
    .where(
      and(eq(ocorrencias.id, idValido.data), eq(ocorrencias.competenciaId, vigor.competencia.id)),
    );

  if (!ocorrencia) {
    return null;
  }

  const evidencias = await db
    .select({
      nome: ocorrenciaEvidencias.nome,
      tipoMime: ocorrenciaEvidencias.tipoMime,
      largura: ocorrenciaEvidencias.largura,
      altura: ocorrenciaEvidencias.altura,
      conteudo: ocorrenciaEvidencias.conteudo,
    })
    .from(ocorrenciaEvidencias)
    .where(eq(ocorrenciaEvidencias.ocorrenciaId, idValido.data))
    .orderBy(asc(ocorrenciaEvidencias.ordem), asc(ocorrenciaEvidencias.criadoEm));

  return {
    assunto: ocorrencia.assunto,
    posto: { codigo: ocorrencia.postoCodigo, nome: ocorrencia.postoNome },
    data: ocorrencia.data,
    descricao: ocorrencia.descricao,
    registradoPor: ocorrencia.registradoPor,
    registradoEm: ocorrencia.criadoEm,
    // O `check` do banco ja garante os dois tipos; o filtro so estreita o tipo.
    evidencias: evidencias.flatMap(({ tipoMime, ...evidencia }) =>
      ehTipoDaEvidencia(tipoMime) ? [{ ...evidencia, tipoMime }] : [],
    ),
  };
}
