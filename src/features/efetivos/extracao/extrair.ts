import "server-only";

import { and, eq, inArray, lt, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import {
  efetivosExtraidos,
  extracoesEfetivo,
  gruposEfetivo,
  mensagensEfetivo,
  relatoriosEfetivo,
} from "@/db/schema";
import { FUSO_DO_PORTAL } from "@/features/competencias/periodo";
import { env } from "@/lib/env";

import { montarCatalogo } from "./catalogo";
import { lerComClaude } from "./claude";
import {
  blocosDasMensagens,
  textoDoCatalogo,
  type CatalogoDaExtracao,
  type ImagemAceita,
  type MensagemParaExtrair,
} from "./prompt";
import { interpretarSaida } from "./saida";

/**
 * O job da fase 2: junta as mensagens de cada grupo por dia, espera o lider
 * terminar de mandar, pede ao Claude que as leia e grava os relatorios
 * **a confirmar**.
 *
 * **O lote e o dia inteiro do grupo, e nao so as mensagens novas.** A mensagem
 * das 14h pode corrigir a das 7h, e lida sozinha nao diria isso. Por isso uma
 * mensagem nova num dia ja extraido faz o dia ser lido de novo, e os relatorios
 * ainda nao confirmados da leitura anterior viram `substituido`.
 *
 * **O dia esta pronto quando a ultima mensagem tem mais de
 * `EFETIVOS_EXTRACAO_ESPERA_MINUTOS`** e nenhuma imagem do dia ainda esta
 * baixando (ate `ESPERA_DA_IMAGEM_MINUTOS`; depois disso vai sem ela).
 *
 * **Duas execucoes nunca leem o mesmo dia ao mesmo tempo**: a extracao nasce
 * `em_andamento` e o indice parcial unico recusa a segunda. Extracao que ficou
 * `em_andamento` por mais de `INTERROMPIDA_MINUTOS` (o processo caiu no meio)
 * vira `erro` e devolve as mensagens a fila.
 *
 * **Erro transitorio devolve as mensagens a fila; permanente as marca `erro`.**
 * Limite de uso ou API fora se resolvem sozinhos na proxima execucao; chave
 * recusada ou resposta fora do formato nao, e repetir a cada minuto so gastaria
 * — esses dias esperam o "Extrair agora".
 *
 * A chamada ao Claude acontece **fora** de transacao: segurar uma transacao
 * aberta durante um minuto de HTTP prenderia as linhas que o webhook grava.
 */

const LOTES_POR_EXECUCAO = 5;
const INTERROMPIDA_MINUTOS = 15;
const ESPERA_DA_IMAGEM_MINUTOS = 30;

/** O limite da API do Claude por imagem. A coleta aceita ate 10 MB. */
const IMAGEM_MAXIMA_DA_API = 5 * 1024 * 1024;

const IMAGENS_ACEITAS = new Set<string>(["image/jpeg", "image/png", "image/webp"]);

const formatoDaHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_DO_PORTAL,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** O inicio e o fim do dia no fuso do portal, como instantes do banco. */
function limitesDoDia(dia: string) {
  return {
    inicio: sql`((${dia})::date::timestamp at time zone ${FUSO_DO_PORTAL})`,
    fim: sql`(((${dia})::date + 1)::timestamp at time zone ${FUSO_DO_PORTAL})`,
  };
}

export type LoteDeExtracao = { grupoEfetivoId: string; dia: string };

export type ResultadoDoLote =
  | { status: "concluida"; extracaoId: string; relatorios: number; registros: number }
  | { status: "erro"; extracaoId: string; erro: string; transitorio: boolean }
  /** Outra execucao ja esta lendo este dia. */
  | { status: "ocupado" }
  /** Nenhuma mensagem do dia tem o que ler (so audio, imagem que nao baixou...). */
  | { status: "vazio" };

export type ResumoDaExecucao =
  | { status: "desligada"; motivo: string }
  | {
      status: "executada";
      interrompidas: number;
      lotes: (LoteDeExtracao & ResultadoDoLote)[];
    };

/** A extracao so roda com a chave da API configurada. */
export function extracaoLigada() {
  return Boolean(env.ANTHROPIC_API_KEY);
}

/**
 * Extracoes presas em `em_andamento` (o processo caiu no meio da chamada)
 * viram `erro`, e as mensagens delas voltam para a fila.
 */
async function recuperarInterrompidas(agora: Date) {
  const limite = new Date(agora.getTime() - INTERROMPIDA_MINUTOS * 60_000);

  return db.transaction(async (tx) => {
    const presas = await tx
      .update(extracoesEfetivo)
      .set({ status: "erro", erro: "Extracao interrompida no meio.", concluidaEm: agora })
      .where(
        and(eq(extracoesEfetivo.status, "em_andamento"), lt(extracoesEfetivo.iniciadaEm, limite)),
      )
      .returning({ id: extracoesEfetivo.id });

    if (presas.length > 0) {
      await tx
        .update(mensagensEfetivo)
        .set({ status: "pendente" })
        .where(
          and(
            inArray(
              mensagensEfetivo.extracaoId,
              presas.map((presa) => presa.id),
            ),
            eq(mensagensEfetivo.status, "em_extracao"),
          ),
        );
    }

    return presas.length;
  });
}

/**
 * Os dias prontos para extrair: de grupo ativo, com mensagem pendente, sem
 * mensagem nova ha `EFETIVOS_EXTRACAO_ESPERA_MINUTOS` e sem imagem ainda
 * baixando. O mais antigo primeiro.
 */
async function lotesProntos(agora: Date): Promise<LoteDeExtracao[]> {
  const limite = new Date(agora.getTime() - env.EFETIVOS_EXTRACAO_ESPERA_MINUTOS * 60_000);
  const limiteDaImagem = new Date(agora.getTime() - ESPERA_DA_IMAGEM_MINUTOS * 60_000);

  // `dias` sai do indice parcial das pendentes; o resto olha o dia inteiro
  // daqueles grupos, porque a espera conta da ultima mensagem, e nao da
  // ultima pendente.
  const resultado = await db.execute<{ grupo_efetivo_id: string; dia: string }>(sql`
    with dias as (
      select distinct
        ${mensagensEfetivo.grupoEfetivoId} as grupo_efetivo_id,
        (${mensagensEfetivo.enviadaEm} at time zone ${FUSO_DO_PORTAL})::date as dia
      from ${mensagensEfetivo}
      where ${mensagensEfetivo.status} = 'pendente'
    )
    select dias.grupo_efetivo_id, dias.dia::text as dia
    from dias
    join ${gruposEfetivo} on ${gruposEfetivo.id} = dias.grupo_efetivo_id
      and ${gruposEfetivo.ativo}
    join ${mensagensEfetivo} on ${mensagensEfetivo.grupoEfetivoId} = dias.grupo_efetivo_id
      and ${mensagensEfetivo.enviadaEm} >= (dias.dia::timestamp at time zone ${FUSO_DO_PORTAL})
      and ${mensagensEfetivo.enviadaEm} < ((dias.dia + 1)::timestamp at time zone ${FUSO_DO_PORTAL})
    group by dias.grupo_efetivo_id, dias.dia
    having max(${mensagensEfetivo.enviadaEm}) <= ${limite}
      and not bool_or(${mensagensEfetivo.status} = 'em_extracao')
      -- Mensagem de texto tem imagem_status nulo, e "nulo = 'pendente'" e nulo:
      -- sem o coalesce, dia so de texto nunca ficaria pronto.
      and not coalesce(bool_or(
        ${mensagensEfetivo.imagemStatus} = 'pendente'
        and ${mensagensEfetivo.recebidoEm} > ${limiteDaImagem}
      ), false)
    order by min(${mensagensEfetivo.enviadaEm})
    limit ${LOTES_POR_EXECUCAO}
  `);

  return resultado.rows.map((linha) => ({
    grupoEfetivoId: linha.grupo_efetivo_id,
    dia: linha.dia,
  }));
}

/** O que a mensagem tem para ler: texto ou imagem baixada. */
function temConteudo(mensagem: {
  texto: string | null;
  imagemStatus: string | null;
  imagemMime: string | null;
}) {
  return (
    Boolean(mensagem.texto?.trim()) ||
    (mensagem.imagemStatus === "baixada" && IMAGENS_ACEITAS.has(mensagem.imagemMime ?? ""))
  );
}

/**
 * Le um dia de um grupo. Usado pelo job (para os dias prontos) e pelo botao
 * "Extrair agora" (que nao espera nada e inclui as mensagens que deram erro).
 */
export async function extrairLote(
  lote: LoteDeExtracao,
  opcoes: { catalogo?: CatalogoDaExtracao; solicitadaPor?: string | null } = {},
): Promise<ResultadoDoLote> {
  const { inicio, fim } = limitesDoDia(lote.dia);

  // 1. Reserva o dia: cria a extracao `em_andamento` e prende as mensagens a
  // ela. Tudo numa transacao curta, antes da chamada.
  const reserva = await db.transaction(async (tx) => {
    const [grupo] = await tx
      .select({
        nome: gruposEfetivo.nome,
        postoId: gruposEfetivo.postoId,
        observacoes: gruposEfetivo.observacoesExtracao,
      })
      .from(gruposEfetivo)
      .where(eq(gruposEfetivo.id, lote.grupoEfetivoId));

    if (!grupo) {
      return { status: "vazio" as const };
    }

    const doDia = await tx
      .select({
        id: mensagensEfetivo.id,
        tipo: mensagensEfetivo.tipo,
        texto: mensagensEfetivo.texto,
        imagemStatus: mensagensEfetivo.imagemStatus,
        imagemMime: mensagensEfetivo.imagemMime,
        status: mensagensEfetivo.status,
      })
      .from(mensagensEfetivo)
      .where(
        and(
          eq(mensagensEfetivo.grupoEfetivoId, lote.grupoEfetivoId),
          sql`${mensagensEfetivo.enviadaEm} >= ${inicio}`,
          sql`${mensagensEfetivo.enviadaEm} < ${fim}`,
          ne(mensagensEfetivo.status, "ignorada"),
        ),
      );

    if (doDia.some((mensagem) => mensagem.status === "em_extracao")) {
      return { status: "ocupado" as const };
    }

    const semConteudo = doDia.filter((mensagem) => !temConteudo(mensagem));
    const legiveis = doDia.filter(temConteudo);

    // Audio, figurinha e imagem que nao baixou nao tem o que ler. Sairem da
    // fila e o que impede o dia de voltar a ficar "pronto" a cada execucao; se
    // a imagem baixar depois ("Baixar de novo"), ela volta a ser pendente.
    if (semConteudo.length > 0) {
      await tx
        .update(mensagensEfetivo)
        .set({ status: "ignorada" })
        .where(
          inArray(
            mensagensEfetivo.id,
            semConteudo.map((mensagem) => mensagem.id),
          ),
        );
    }

    if (legiveis.length === 0) {
      return { status: "vazio" as const };
    }

    const [extracao] = await tx
      .insert(extracoesEfetivo)
      .values({
        grupoEfetivoId: lote.grupoEfetivoId,
        dia: lote.dia,
        mensagens: legiveis.length,
        modelo: env.EFETIVOS_EXTRACAO_MODELO,
        solicitadaPor: opcoes.solicitadaPor ?? null,
      })
      .onConflictDoNothing()
      .returning({ id: extracoesEfetivo.id });

    if (!extracao) {
      return { status: "ocupado" as const };
    }

    await tx
      .update(mensagensEfetivo)
      .set({ status: "em_extracao", extracaoId: extracao.id })
      .where(
        inArray(
          mensagensEfetivo.id,
          legiveis.map((mensagem) => mensagem.id),
        ),
      );

    return { status: "reservado" as const, extracaoId: extracao.id, grupo };
  });

  if (reserva.status !== "reservado") {
    return reserva;
  }

  const { extracaoId, grupo } = reserva;

  try {
    // 2. As mensagens com as imagens, na ordem em que chegaram. Os bytes so
    // saem do banco aqui, fora da transacao da reserva.
    const mensagens = await db
      .select({
        id: mensagensEfetivo.id,
        texto: mensagensEfetivo.texto,
        remetenteNome: mensagensEfetivo.remetenteNome,
        remetenteTelefone: mensagensEfetivo.remetenteTelefone,
        editadaEm: mensagensEfetivo.editadaEm,
        enviadaEm: mensagensEfetivo.enviadaEm,
        imagemStatus: mensagensEfetivo.imagemStatus,
        imagemMime: mensagensEfetivo.imagemMime,
        imagemTamanho: mensagensEfetivo.imagemTamanho,
        imagem: mensagensEfetivo.imagem,
      })
      .from(mensagensEfetivo)
      .where(eq(mensagensEfetivo.extracaoId, extracaoId))
      .orderBy(mensagensEfetivo.enviadaEm, mensagensEfetivo.recebidoEm);

    const paraExtrair = mensagens.map((mensagem): MensagemParaExtrair => {
      let imagem: MensagemParaExtrair["imagem"] = null;
      let avisoDaImagem: string | null = null;

      if (mensagem.imagemStatus === "baixada" && mensagem.imagem) {
        if (mensagem.imagem.byteLength > IMAGEM_MAXIMA_DA_API) {
          avisoDaImagem = "imagem acima de 5 MB, nao enviada para leitura";
        } else {
          imagem = {
            base64: Buffer.from(mensagem.imagem).toString("base64"),
            mime: mensagem.imagemMime as ImagemAceita,
          };
        }
      } else if (mensagem.imagemStatus === "falhou" || mensagem.imagemStatus === "pendente") {
        avisoDaImagem = "a mensagem tinha uma imagem que nao foi baixada";
      }

      return {
        hora: formatoDaHora.format(mensagem.enviadaEm),
        remetente: mensagem.remetenteNome ?? mensagem.remetenteTelefone,
        texto: mensagem.texto,
        editada: mensagem.editadaEm !== null,
        imagem,
        avisoDaImagem,
      };
    });

    const catalogo = opcoes.catalogo ?? (await montarCatalogo());
    const postoDoGrupo = grupo.postoId
      ? (catalogo.postos.find((posto) => posto.id === grupo.postoId) ?? null)
      : null;

    // 3. A chamada.
    const resultado = await lerComClaude({
      catalogo: textoDoCatalogo(catalogo),
      blocos: blocosDasMensagens(
        {
          dia: lote.dia,
          nome: grupo.nome,
          posto: postoDoGrupo,
          observacoes: grupo.observacoes,
        },
        paraExtrair,
      ),
    });

    if (!resultado.ok) {
      await registrarErro(extracaoId, resultado.erro, resultado.transitorio, {
        modelo: resultado.modelo,
        uso: resultado.uso,
      });
      return {
        status: "erro",
        extracaoId,
        erro: resultado.erro,
        transitorio: resultado.transitorio,
      };
    }

    const relatorios = interpretarSaida(resultado.saida, {
      catalogo,
      mensagens: mensagens.map((mensagem) => mensagem.id),
      dia: lote.dia,
    });

    // 4. A gravacao: a leitura anterior do dia sai, a nova entra, e as
    // mensagens ficam `extraida` — tudo junto ou nada.
    await db.transaction(async (tx) => {
      await tx
        .update(relatoriosEfetivo)
        .set({ status: "substituido" })
        .where(
          and(
            eq(relatoriosEfetivo.status, "a_confirmar"),
            inArray(
              relatoriosEfetivo.extracaoId,
              tx
                .select({ id: extracoesEfetivo.id })
                .from(extracoesEfetivo)
                .where(
                  and(
                    eq(extracoesEfetivo.grupoEfetivoId, lote.grupoEfetivoId),
                    eq(extracoesEfetivo.dia, lote.dia),
                    ne(extracoesEfetivo.id, extracaoId),
                  ),
                ),
            ),
          ),
        );

      for (const relatorio of relatorios) {
        const [linha] = await tx
          .insert(relatoriosEfetivo)
          .values({
            extracaoId,
            mensagemId: relatorio.mensagemId,
            ordem: relatorio.ordem,
            postoTexto: relatorio.postoTexto,
            postoId: relatorio.postoId,
            cidade: relatorio.cidade,
            data: relatorio.data,
            dataInferida: relatorio.dataInferida,
            periodo: relatorio.periodo,
            lideranca: relatorio.lideranca,
            alertas: relatorio.alertas,
          })
          .returning({ id: relatoriosEfetivo.id });

        if (relatorio.registros.length > 0) {
          await tx
            .insert(efetivosExtraidos)
            .values(
              relatorio.registros.map((registro) => ({ ...registro, relatorioId: linha.id })),
            );
        }
      }

      await tx
        .update(extracoesEfetivo)
        .set({
          status: "concluida",
          modeloResposta: resultado.modelo,
          resposta: resultado.bruto,
          tokensEntrada: resultado.uso.entrada,
          tokensSaida: resultado.uso.saida,
          tokensCacheLeitura: resultado.uso.cacheLeitura,
          tokensCacheEscrita: resultado.uso.cacheEscrita,
          concluidaEm: new Date(),
        })
        .where(eq(extracoesEfetivo.id, extracaoId));

      // So as que continuam `em_extracao`: a editada no meio da chamada voltou
      // a `pendente` e precisa de outra leitura.
      await tx
        .update(mensagensEfetivo)
        .set({ status: "extraida" })
        .where(
          and(
            eq(mensagensEfetivo.extracaoId, extracaoId),
            eq(mensagensEfetivo.status, "em_extracao"),
          ),
        );
    });

    return {
      status: "concluida",
      extracaoId,
      relatorios: relatorios.length,
      registros: relatorios.reduce((soma, relatorio) => soma + relatorio.registros.length, 0),
    };
  } catch (erro) {
    // Falha do banco ou do codigo, e nao da API: a transacao da gravacao voltou
    // inteira, e o dia volta para a fila.
    console.error("[efetivos/extracao] falha ao extrair", { extracaoId, erro });
    const mensagem = "Falha interna ao gravar a extracao.";
    await registrarErro(extracaoId, mensagem, true, {});
    return { status: "erro", extracaoId, erro: mensagem, transitorio: true };
  }
}

async function registrarErro(
  extracaoId: string,
  erro: string,
  transitorio: boolean,
  dados: {
    modelo?: string;
    uso?: { entrada: number; saida: number; cacheLeitura: number; cacheEscrita: number };
  },
) {
  await db.transaction(async (tx) => {
    await tx
      .update(extracoesEfetivo)
      .set({
        status: "erro",
        erro,
        modeloResposta: dados.modelo ?? null,
        tokensEntrada: dados.uso?.entrada ?? null,
        tokensSaida: dados.uso?.saida ?? null,
        tokensCacheLeitura: dados.uso?.cacheLeitura ?? null,
        tokensCacheEscrita: dados.uso?.cacheEscrita ?? null,
        concluidaEm: new Date(),
      })
      .where(eq(extracoesEfetivo.id, extracaoId));

    await tx
      .update(mensagensEfetivo)
      .set({ status: transitorio ? "pendente" : "erro" })
      .where(
        and(
          eq(mensagensEfetivo.extracaoId, extracaoId),
          eq(mensagensEfetivo.status, "em_extracao"),
        ),
      );
  });
}

/** Uma execucao do job: recupera as interrompidas e le os dias prontos. */
export async function extrairDiasProntos(agora = new Date()): Promise<ResumoDaExecucao> {
  if (!extracaoLigada()) {
    return { status: "desligada", motivo: "ANTHROPIC_API_KEY nao configurada." };
  }

  const interrompidas = await recuperarInterrompidas(agora);
  const lotes = await lotesProntos(agora);

  if (lotes.length === 0) {
    return { status: "executada", interrompidas, lotes: [] };
  }

  // Um catalogo para a execucao inteira: e o mesmo texto para todos os grupos,
  // e e isso que deixa ele no cache do prompt de um grupo para o outro.
  const catalogo = await montarCatalogo();
  const resultados: (LoteDeExtracao & ResultadoDoLote)[] = [];

  // Um de cada vez: a fila e pequena (dezenas de grupos por dia), e em paralelo
  // so trocaria o limite de uso da API por velocidade que ninguem espera.
  for (const lote of lotes) {
    resultados.push({ ...lote, ...(await extrairLote(lote, { catalogo })) });
  }

  return { status: "executada", interrompidas, lotes: resultados };
}
