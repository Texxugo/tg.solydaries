import "server-only";

import { and, asc, count, desc, eq, max, notExists, sql, type SQL } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { gruposDetectados, gruposEfetivo, mensagensEfetivo, postos } from "@/db/schema";
import { FUSO_DO_PORTAL } from "@/features/competencias/periodo";

import {
  MENSAGENS_POR_PAGINA,
  type FiltrosDeMensagens,
  type GrupoMonitorado,
  type GrupoNaoCadastrado,
  type PaginaDeMensagens,
} from "./types";

/**
 * Leituras da coleta do efetivo pelo WhatsApp.
 *
 * Grupos sao cadastro e mensagens valem pela data em que chegaram: nenhuma
 * leitura daqui passa pela competencia, como o lancamento de efetivo.
 */

const formatador = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_DO_PORTAL,
  dateStyle: "short",
  timeStyle: "short",
});

/** Data e hora no fuso do portal, formatadas no servidor (o cliente nao reformata). */
function formatarInstante(instante: Date) {
  return formatador.format(instante);
}

/** Os grupos cadastrados, ativos primeiro, com quantas mensagens cada um mandou. */
export async function listarGruposMonitorados(): Promise<GrupoMonitorado[]> {
  await connection();

  const contagem = db
    .select({
      grupoEfetivoId: mensagensEfetivo.grupoEfetivoId,
      mensagens: count().as("mensagens"),
      ultima: max(mensagensEfetivo.enviadaEm).as("ultima"),
    })
    .from(mensagensEfetivo)
    .groupBy(mensagensEfetivo.grupoEfetivoId)
    .as("contagem");

  const linhas = await db
    .select({
      id: gruposEfetivo.id,
      grupoId: gruposEfetivo.grupoId,
      nome: gruposEfetivo.nome,
      ativo: gruposEfetivo.ativo,
      observacoesExtracao: gruposEfetivo.observacoesExtracao,
      postoId: postos.id,
      postoCodigo: postos.codigo,
      postoNome: postos.nome,
      mensagens: contagem.mensagens,
      ultima: contagem.ultima,
    })
    .from(gruposEfetivo)
    .leftJoin(postos, eq(postos.id, gruposEfetivo.postoId))
    .leftJoin(contagem, eq(contagem.grupoEfetivoId, gruposEfetivo.id))
    .orderBy(desc(gruposEfetivo.ativo), asc(sql`lower(${gruposEfetivo.nome})`));

  return linhas.map((linha) => ({
    id: linha.id,
    grupoId: linha.grupoId,
    nome: linha.nome,
    ativo: linha.ativo,
    observacoesExtracao: linha.observacoesExtracao,
    posto:
      linha.postoId && linha.postoCodigo && linha.postoNome
        ? { id: linha.postoId, codigo: linha.postoCodigo, nome: linha.postoNome }
        : null,
    mensagens: Number(linha.mensagens ?? 0),
    // O `max()` do subselect pode voltar como texto: o Drizzle so converte o
    // que reconhece como coluna `timestamp`. `new Date()` le os dois.
    ultimaMensagem: linha.ultima ? formatarInstante(new Date(linha.ultima)) : null,
  }));
}

/**
 * Os grupos que mandaram mensagem e nao estao cadastrados, o mais recente
 * primeiro. Os ocultos so vem quando pedidos; a contagem deles vem sempre, para
 * a tela oferecer o link.
 */
export async function listarGruposNaoCadastrados(
  mostrarOcultos: boolean,
): Promise<{ grupos: GrupoNaoCadastrado[]; ocultos: number }> {
  await connection();

  // Cadastrar apaga a linha (`salvarGrupo`); o `not exists` cobre a que tenha
  // chegado entre o cadastro e a proxima mensagem de outro grupo.
  const naoCadastrado = notExists(
    db
      .select({ id: gruposEfetivo.id })
      .from(gruposEfetivo)
      .where(eq(gruposEfetivo.grupoId, gruposDetectados.grupoId)),
  );

  const [linhas, [ocultos]] = await Promise.all([
    db
      .select()
      .from(gruposDetectados)
      .where(
        mostrarOcultos ? naoCadastrado : and(naoCadastrado, eq(gruposDetectados.oculto, false)),
      )
      .orderBy(desc(gruposDetectados.ultimaMensagemEm)),
    db
      .select({ total: count() })
      .from(gruposDetectados)
      .where(and(naoCadastrado, eq(gruposDetectados.oculto, true))),
  ]);

  return {
    grupos: linhas.map((linha) => ({
      grupoId: linha.grupoId,
      nome: linha.nome,
      mensagens: linha.mensagens,
      primeiraMensagem: formatarInstante(linha.primeiraMensagemEm),
      ultimaMensagem: formatarInstante(linha.ultimaMensagemEm),
      oculto: linha.oculto,
    })),
    ocultos: ocultos?.total ?? 0,
  };
}

/** Um grupo cadastrado, ou `null` (404). */
export async function obterGrupoMonitorado(id: string): Promise<GrupoMonitorado | null> {
  const grupos = await listarGruposMonitorados();
  return grupos.find((grupo) => grupo.id === id) ?? null;
}

/**
 * O dia de envio no fuso do portal, como intervalo de instantes: o indice
 * `(grupo, enviada_em)` serve a consulta, o que `(enviada_em at time zone
 * ...)::date = ...` nao faria.
 */
function noDia(data: string): SQL {
  return sql`${mensagensEfetivo.enviadaEm} >= (${data}::date)::timestamp at time zone ${FUSO_DO_PORTAL}
    and ${mensagensEfetivo.enviadaEm} < (${data}::date + 1)::timestamp at time zone ${FUSO_DO_PORTAL}`;
}

/** As mensagens de um grupo, mais recentes primeiro, com os filtros da URL. */
export async function listarMensagensDoGrupo(
  grupoEfetivoId: string,
  filtros: FiltrosDeMensagens,
): Promise<PaginaDeMensagens> {
  await connection();

  const condicoes = [
    eq(mensagensEfetivo.grupoEfetivoId, grupoEfetivoId),
    filtros.data ? noDia(filtros.data) : undefined,
    filtros.status ? eq(mensagensEfetivo.status, filtros.status) : undefined,
  ];
  const onde = and(...condicoes);

  const [{ total } = { total: 0 }] = await db
    .select({ total: count() })
    .from(mensagensEfetivo)
    .where(onde);

  const paginas = Math.max(1, Math.ceil(total / MENSAGENS_POR_PAGINA));
  // Pagina alem do fim cai na ultima, como nas outras listas: link velho nao
  // vira tela vazia.
  const pagina = Math.min(filtros.pagina, paginas);

  // Tudo menos a imagem: os bytes so saem pela rota da imagem.
  const linhas = await db
    .select({
      id: mensagensEfetivo.id,
      messageId: mensagensEfetivo.messageId,
      remetenteNome: mensagensEfetivo.remetenteNome,
      remetenteTelefone: mensagensEfetivo.remetenteTelefone,
      tipo: mensagensEfetivo.tipo,
      texto: mensagensEfetivo.texto,
      textoOriginal: mensagensEfetivo.textoOriginal,
      editadaEm: mensagensEfetivo.editadaEm,
      imagemStatus: mensagensEfetivo.imagemStatus,
      imagemErro: mensagensEfetivo.imagemErro,
      imagemTamanho: mensagensEfetivo.imagemTamanho,
      enviadaEm: mensagensEfetivo.enviadaEm,
      recebidoEm: mensagensEfetivo.recebidoEm,
      status: mensagensEfetivo.status,
      payload: mensagensEfetivo.payload,
    })
    .from(mensagensEfetivo)
    .where(onde)
    .orderBy(desc(mensagensEfetivo.enviadaEm), desc(mensagensEfetivo.recebidoEm))
    .limit(MENSAGENS_POR_PAGINA)
    .offset((pagina - 1) * MENSAGENS_POR_PAGINA);

  return {
    total,
    pagina,
    paginas,
    mensagens: linhas.map((linha) => ({
      id: linha.id,
      messageId: linha.messageId,
      remetenteNome: linha.remetenteNome,
      remetenteTelefone: linha.remetenteTelefone,
      tipo: linha.tipo,
      texto: linha.texto,
      textoOriginal: linha.textoOriginal,
      editada: linha.editadaEm ? formatarInstante(linha.editadaEm) : null,
      imagemStatus: linha.imagemStatus,
      imagemErro: linha.imagemErro,
      imagemTamanho: linha.imagemTamanho,
      enviada: formatarInstante(linha.enviadaEm),
      recebida: formatarInstante(linha.recebidoEm),
      status: linha.status,
      payload: JSON.stringify(linha.payload, null, 2),
    })),
  };
}

/** Os bytes da imagem de uma mensagem, para a rota que a entrega ao navegador. */
export async function abrirImagemDaMensagem(
  mensagemId: string,
): Promise<{ conteudo: Uint8Array; mime: string } | null> {
  await connection();

  const [linha] = await db
    .select({ conteudo: mensagensEfetivo.imagem, mime: mensagensEfetivo.imagemMime })
    .from(mensagensEfetivo)
    .where(eq(mensagensEfetivo.id, mensagemId))
    .limit(1);

  return linha?.conteudo && linha.mime ? { conteudo: linha.conteudo, mime: linha.mime } : null;
}
