import "server-only";

import { and, asc, count, desc, eq, max, notExists, sql } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import { gruposDetectados, gruposEfetivo, mensagensEfetivo, postos } from "@/db/schema";

import { hojeNoPortal } from "@/features/competencias/periodo";
import { env } from "@/lib/env";

import { enviadaNoDia, formatarHoraDoInstante, formatarInstante } from "./instantes";
import type {
  DiaDoGrupo,
  EstadoDaLeitura,
  GrupoMonitorado,
  GrupoNaoCadastrado,
  MensagemColetada,
} from "./types";

/**
 * Leituras da coleta do efetivo pelo WhatsApp.
 *
 * Grupos sao cadastro e mensagens valem pela data em que chegaram: nenhuma
 * leitura daqui passa pela competencia, como o lancamento de efetivo.
 */

type LeituraDoDia = { total: number; leitura: EstadoDaLeitura; ultima: Date | null };

const contarStatus = (status: string) =>
  sql<number>`count(*) filter (where ${mensagensEfetivo.status} = ${status})`.mapWith(Number);

/**
 * A leitura das mensagens de um dia, por grupo. Sai do status das mensagens, o
 * mesmo que o job olha: alguma em extracao e "lendo"; alguma pendente,
 * "aguardando" (o dia volta para a fila a cada mensagem nova); alguma com erro
 * permanente, "erro"; o resto foi lido (extraida ou ignorada).
 */
async function leiturasDoDia(dia: string, grupoEfetivoId?: string) {
  const linhas = await db
    .select({
      grupoEfetivoId: mensagensEfetivo.grupoEfetivoId,
      total: count(),
      lendo: contarStatus("em_extracao"),
      pendentes: contarStatus("pendente"),
      erros: contarStatus("erro"),
      ultima: max(mensagensEfetivo.enviadaEm),
    })
    .from(mensagensEfetivo)
    .where(
      and(
        enviadaNoDia(dia),
        grupoEfetivoId ? eq(mensagensEfetivo.grupoEfetivoId, grupoEfetivoId) : undefined,
      ),
    )
    .groupBy(mensagensEfetivo.grupoEfetivoId);

  const leituras = new Map<string, LeituraDoDia>();

  for (const linha of linhas) {
    const leitura: EstadoDaLeitura =
      linha.lendo > 0
        ? "lendo"
        : linha.pendentes > 0
          ? "aguardando"
          : linha.erros > 0
            ? "erro"
            : "lida";

    leituras.set(linha.grupoEfetivoId, {
      total: linha.total,
      leitura,
      ultima: linha.ultima ? new Date(linha.ultima) : null,
    });
  }

  return leituras;
}

/**
 * Os grupos cadastrados, ativos primeiro, com quantas mensagens cada um mandou
 * e como esta a leitura das de hoje.
 */
export async function listarGruposMonitorados(): Promise<GrupoMonitorado[]> {
  await connection();

  const leiturasDeHoje = leiturasDoDia(hojeNoPortal());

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

  const hoje = await leiturasDeHoje;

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
    hoje: hoje.get(linha.id)?.total ?? 0,
    leituraDeHoje: hoje.get(linha.id)?.leitura ?? "sem_mensagens",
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
 * Um dia do grupo: todas as mensagens, na ordem em que chegaram, e a leitura
 * delas. Sem paginacao nem filtro de status: um dia de um grupo cabe numa tela,
 * e e o dia inteiro que a extracao le.
 */
export async function obterDiaDoGrupo(grupoEfetivoId: string, dia: string): Promise<DiaDoGrupo> {
  await connection();

  // Tudo menos a imagem: os bytes so saem pela rota da imagem.
  const [linhas, leituras] = await Promise.all([
    db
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
      .where(and(eq(mensagensEfetivo.grupoEfetivoId, grupoEfetivoId), enviadaNoDia(dia)))
      .orderBy(asc(mensagensEfetivo.enviadaEm), asc(mensagensEfetivo.recebidoEm)),
    leiturasDoDia(dia, grupoEfetivoId),
  ]);

  const leitura = leituras.get(grupoEfetivoId);
  const mensagens: MensagemColetada[] = linhas.map((linha) => ({
    id: linha.id,
    messageId: linha.messageId,
    remetenteNome: linha.remetenteNome,
    remetenteTelefone: linha.remetenteTelefone,
    tipo: linha.tipo,
    texto: linha.texto,
    textoOriginal: linha.textoOriginal,
    editada: linha.editadaEm ? formatarHoraDoInstante(linha.editadaEm) : null,
    imagemStatus: linha.imagemStatus,
    imagemErro: linha.imagemErro,
    imagemTamanho: linha.imagemTamanho,
    enviada: formatarInstante(linha.enviadaEm),
    hora: formatarHoraDoInstante(linha.enviadaEm),
    recebida: formatarInstante(linha.recebidoEm),
    status: linha.status,
    payload: JSON.stringify(linha.payload, null, 2),
  }));

  return {
    mensagens,
    leitura: leitura?.leitura ?? "sem_mensagens",
    prontoAs:
      leitura?.leitura === "aguardando" && leitura.ultima
        ? formatarHoraDoInstante(
            new Date(leitura.ultima.getTime() + env.EFETIVOS_EXTRACAO_ESPERA_MINUTOS * 60_000),
          )
        : null,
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
