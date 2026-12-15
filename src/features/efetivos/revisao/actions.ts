"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import {
  efetivos,
  efetivosExtraidos,
  postos,
  relatoriosEfetivo,
  type EfetivoComportamento,
} from "@/db/schema";
import { exigirAcesso } from "@/features/auth/queries";
import { conflitosDoDia, type Turno } from "@/features/efetivos/conflitos";
import { AREA_EFETIVOS } from "@/features/efetivos/types";
import { colunasDoColaborador } from "@/features/extras/colaborador";
import { preencherComoEfeito } from "@/features/preenchimento/efetivo-e-ponto";
import {
  SEM_EXCECAO,
  ativosDoLote,
  cadastroValido,
  conferirExcecao,
  conflitosDosTurnos,
  turnosDoLancamento,
  type DetalheDaExcecao,
} from "@/features/efetivos/validacao";

import { proximoDaFila } from "./queries";
import {
  cabecalhoDaRevisaoSchema,
  idRelatorioSchema,
  linhaDaRevisaoSchema,
  linhasDaRevisaoSchema,
  type LinhaConfirmada,
} from "./schema";
import { ROTA_REVISAO, hrefDoRelatorio, type RevisaoState } from "./types";

/**
 * Escritas da revisao dos relatorios extraidos (fase 3). So exporta funcoes
 * async (regra do "use server"); tipos e constantes estao em `types.ts`.
 */

const FALHA_GENERICA = "Não foi possível concluir a operação. Tente novamente.";

function erro(mensagem: string, extra: Omit<RevisaoState, "status" | "mensagem"> = {}) {
  return { status: "error", mensagem, versao: Date.now(), ...extra } satisfies RevisaoState;
}

/** Para onde a tela vai depois de decidir: o proximo da fila, ou a fila. */
async function destinoDepoisDe(id: string) {
  const proximo = await proximoDaFila(id);
  return proximo ? hrefDoRelatorio(proximo) : ROTA_REVISAO;
}

/** Recusa vinda de dentro da transacao, antes de qualquer escrita. */
class RelatorioJaRevisado extends Error {}

type LinhaLida = LinhaConfirmada & { nome: string };

type LinhaConferida = {
  linha: LinhaLida;
  detalhe: DetalheDaExcecao;
  comportamento: EfetivoComportamento | null;
};

/**
 * As linhas do formulario, cada uma lida sozinha: o erro volta pela `chave`,
 * no lugar certo, e as demais ficam como estavam. O nome e so para a mensagem
 * de conflito — nada e gravado com ele.
 */
function lerLinhas(
  formData: FormData,
): { ok: true; linhas: LinhaLida[] } | { ok: false; estado: RevisaoState } {
  let bruto: unknown;

  try {
    bruto = JSON.parse(String(formData.get("linhas") ?? "[]"));
  } catch {
    bruto = [];
  }

  const lista = linhasDaRevisaoSchema.safeParse(bruto);

  if (!lista.success) {
    return { ok: false, estado: erro(lista.error.issues[0]?.message ?? "Linhas inválidas.") };
  }

  const errosPorLinha: Record<string, string> = {};
  const linhas: LinhaLida[] = [];

  lista.data.forEach((item, indice) => {
    const campos = typeof item === "object" && item ? (item as Record<string, unknown>) : {};
    const lida = linhaDaRevisaoSchema.safeParse(item);

    if (lida.success) {
      linhas.push({ ...lida.data, nome: String(campos.nome ?? "").slice(0, 120) });
    } else {
      errosPorLinha[String(campos.chave ?? indice)] =
        lida.error.issues[0]?.message ?? "Linha inválida";
    }
  });

  return Object.keys(errosPorLinha).length > 0
    ? { ok: false, estado: erroNasLinhas(errosPorLinha) }
    : { ok: true, linhas };
}

function erroNasLinhas(errosPorLinha: Record<string, string>) {
  return erro("Confira as linhas destacadas.", { erros: { linhas: errosPorLinha } });
}

/**
 * As conferencias do lancamento um a um (`validacao.ts`), linha a linha: pessoa
 * e local ativos (numa consulta so para o relatorio inteiro) e o que a excecao
 * pede pelo comportamento do tipo.
 */
async function conferirLinhas(
  linhas: LinhaLida[],
  postoId: string,
): Promise<{ ok: true; conferidas: LinhaConferida[] } | { ok: false; estado: RevisaoState }> {
  const { pessoaAtiva, localAtivo } = await ativosDoLote(linhas);
  const errosPorLinha: Record<string, string> = {};
  const conferidas: LinhaConferida[] = [];

  for (const linha of linhas) {
    if (!pessoaAtiva(linha.pessoa)) {
      errosPorLinha[linha.chave] = "Pessoa não encontrada ou inativa";
      continue;
    }

    if (!localAtivo(linha.localId)) {
      errosPorLinha[linha.chave] = "Local não encontrado ou inativo";
      continue;
    }

    if (!linha.tipoId) {
      conferidas.push({ linha, detalhe: SEM_EXCECAO, comportamento: null });
      continue;
    }

    const excecao = await conferirExcecao(
      {
        tipoId: linha.tipoId,
        contraparte: linha.contraparte,
        postoOrigemId: linha.postoOrigemId,
        observacao: linha.observacao,
      },
      { pessoaId: linha.pessoa.id, postoId },
    );

    if (excecao.ok) {
      conferidas.push({ linha, detalhe: excecao.detalhe, comportamento: excecao.comportamento });
    } else {
      errosPorLinha[linha.chave] = excecao.mensagem;
    }
  }

  return Object.keys(errosPorLinha).length > 0
    ? { ok: false, estado: erroNasLinhas(errosPorLinha) }
    : { ok: true, conferidas };
}

/**
 * Os conflitos de horario do relatorio: contra o que ja esta lancado e, como
 * so aqui pode acontecer, a mesma pessoa duas vezes no proprio relatorio.
 */
async function conflitosDoRelatorio(conferidas: LinhaConferida[], data: string, postoId: string) {
  const turnos: Turno[] = conferidas.flatMap(({ linha, detalhe, comportamento }) =>
    turnosDoLancamento({
      lancamentoId: `revisao:${linha.chave}`,
      data,
      postoId,
      pessoa: linha.pessoa,
      entrada: linha.entrada,
      saida: linha.saida,
      comportamento,
      detalhe,
      nome: linha.nome,
    }),
  );

  const repetidas = new Set(
    conflitosDoDia(turnos, data).map(
      ({ nome }) =>
        `${nome || "Uma pessoa"} aparece duas vezes neste relatório em horários que se cruzam`,
    ),
  );

  return [...repetidas, ...(await conflitosDosTurnos(data, turnos))];
}

/**
 * Confirma o relatorio: grava as linhas marcadas em `efetivos` e o relatorio
 * passa a `confirmado`.
 *
 * Cada linha passa pelas mesmas conferencias do lancamento um a um, e o
 * conflito de horario tambem e o mesmo — pede confirmacao, e nao recusa.
 *
 * A gravacao e uma transacao, com o relatorio travado (`for update`): duas
 * abas confirmando o mesmo relatorio gravam uma vez so. Linha que ja estava
 * lancada (mesma pessoa, posto, data e entrada) fica como esta, por
 * `on conflict do nothing`, como no rascunho de D-2. Cada lancamento leva o
 * relatorio, e o registro extraido leva o lancamento: e o par que a fase 4 le
 * como correcao.
 */
export async function confirmarRelatorio(
  _estadoAnterior: RevisaoState,
  formData: FormData,
): Promise<RevisaoState> {
  const usuario = await exigirAcesso(AREA_EFETIVOS);

  const cabecalho = cabecalhoDaRevisaoSchema.safeParse({
    relatorioId: String(formData.get("relatorioId") ?? ""),
    data: String(formData.get("data") ?? ""),
    postoId: String(formData.get("postoId") ?? ""),
  });

  if (!cabecalho.success) {
    const campos = z.flattenError(cabecalho.error).fieldErrors;

    return erro("Confira o posto e a data.", {
      erros: { data: campos.data?.[0], postoId: campos.postoId?.[0] },
    });
  }

  const { relatorioId, data, postoId } = cabecalho.data;

  const lidas = lerLinhas(formData);

  if (!lidas.ok) {
    return lidas.estado;
  }

  if (!(await cadastroValido(postos, postoId, false))) {
    return erro("Posto não encontrado ou inativo.", {
      erros: { postoId: "Posto não encontrado ou inativo" },
    });
  }

  const conferencia = await conferirLinhas(lidas.linhas, postoId);

  if (!conferencia.ok) {
    return conferencia.estado;
  }

  const { conferidas } = conferencia;

  if (formData.get("confirmarConflito") !== "1") {
    const conflitos = await conflitosDoRelatorio(conferidas, data, postoId);

    if (conflitos.length > 0) {
      return erro("Conflito de horário.", { conflitos });
    }
  }

  // --- gravacao -------------------------------------------------------------
  let gravados = 0;

  try {
    await db.transaction(async (tx) => {
      const [relatorio] = await tx
        .select({ status: relatoriosEfetivo.status })
        .from(relatoriosEfetivo)
        .where(eq(relatoriosEfetivo.id, relatorioId))
        .for("update");

      if (relatorio?.status !== "a_confirmar") {
        throw new RelatorioJaRevisado();
      }

      for (const { linha, detalhe } of conferidas) {
        const [criado] = await tx
          .insert(efetivos)
          .values({
            data,
            postoId,
            ...colunasDoColaborador(linha.pessoa),
            localId: linha.localId,
            horaEntrada: linha.entrada,
            horaSaida: linha.saida,
            ...detalhe,
            relatorioEfetivoId: relatorioId,
            criadoPor: usuario.id,
          })
          .onConflictDoNothing()
          .returning({ id: efetivos.id });

        if (!criado) {
          continue;
        }

        gravados += 1;

        if (linha.extraidoId) {
          // Preso ao relatorio: um id de registro de outro relatorio, forjado
          // no POST, nao e tocado.
          await tx
            .update(efetivosExtraidos)
            .set({ efetivoId: criado.id })
            .where(
              and(
                eq(efetivosExtraidos.id, linha.extraidoId),
                eq(efetivosExtraidos.relatorioId, relatorioId),
              ),
            );
        }
      }

      await tx
        .update(relatoriosEfetivo)
        .set({ status: "confirmado", revisadoPor: usuario.id, revisadoEm: new Date() })
        .where(eq(relatoriosEfetivo.id, relatorioId));
    });
  } catch (falha) {
    if (falha instanceof RelatorioJaRevisado) {
      refresh();
      return erro("Este relatório já foi revisado (ou substituído por uma leitura nova).");
    }

    console.error("Falha ao confirmar relatorio de efetivo", falha);
    return erro(FALHA_GENERICA);
  }

  const pulados = conferidas.length - gravados;
  // O primeiro ponto de verificacao do preenchimento automatico: quem ja tem
  // batida neste dia ganha o dia trabalhado na grade do posto.
  const escala =
    gravados > 0
      ? await preencherComoEfeito(
          {
            de: data,
            ate: data,
            postoIds: [postoId],
            pessoas: conferidas.map(({ linha }) => linha.pessoa),
          },
          usuario.id,
        )
      : null;

  return {
    status: "success",
    mensagem:
      `${gravados} ${gravados === 1 ? "lançamento gravado" : "lançamentos gravados"}` +
      (pulados > 0
        ? ` (${pulados} já ${pulados === 1 ? "estava lançado" : "estavam lançados"}).`
        : ".") +
      (escala ? ` ${escala}` : ""),
    destino: await destinoDepoisDe(relatorioId),
    versao: Date.now(),
  };
}

/**
 * Descarta o relatorio: nada e lancado. E o caminho do relatorio que nao era
 * efetivo (o Claude leu um aviso como escala) ou que repete outro ja
 * confirmado. Os registros ficam, para a fase 4 saber que a leitura foi
 * recusada.
 */
export async function descartarRelatorio(
  _estadoAnterior: RevisaoState,
  formData: FormData,
): Promise<RevisaoState> {
  const usuario = await exigirAcesso(AREA_EFETIVOS);

  const id = idRelatorioSchema.safeParse(String(formData.get("relatorioId") ?? ""));

  if (!id.success) {
    return erro("Relatório inválido.");
  }

  try {
    const atualizados = await db
      .update(relatoriosEfetivo)
      .set({ status: "descartado", revisadoPor: usuario.id, revisadoEm: new Date() })
      .where(and(eq(relatoriosEfetivo.id, id.data), eq(relatoriosEfetivo.status, "a_confirmar")))
      .returning({ id: relatoriosEfetivo.id });

    if (atualizados.length === 0) {
      refresh();
      return erro("Este relatório já foi revisado (ou substituído por uma leitura nova).");
    }
  } catch (falha) {
    console.error("Falha ao descartar relatorio de efetivo", falha);
    return erro(FALHA_GENERICA);
  }

  return {
    status: "success",
    mensagem: "Relatório descartado.",
    destino: await destinoDepoisDe(id.data),
    versao: Date.now(),
  };
}

/**
 * Devolve a fila um relatorio descartado por engano. So o descartado: o
 * confirmado ja virou lancamentos, que se corrigem na tela do dia.
 */
export async function reabrirRelatorio(
  _estadoAnterior: RevisaoState,
  formData: FormData,
): Promise<RevisaoState> {
  await exigirAcesso(AREA_EFETIVOS);

  const id = idRelatorioSchema.safeParse(String(formData.get("relatorioId") ?? ""));

  if (!id.success) {
    return erro("Relatório inválido.");
  }

  try {
    const atualizados = await db
      .update(relatoriosEfetivo)
      .set({ status: "a_confirmar", revisadoPor: null, revisadoEm: null })
      .where(and(eq(relatoriosEfetivo.id, id.data), eq(relatoriosEfetivo.status, "descartado")))
      .returning({ id: relatoriosEfetivo.id });

    if (atualizados.length === 0) {
      return erro("Só um relatório descartado volta para a fila.");
    }
  } catch (falha) {
    console.error("Falha ao reabrir relatorio de efetivo", falha);
    return erro(FALHA_GENERICA);
  }

  refresh();

  return { status: "success", mensagem: "Relatório de volta à fila.", versao: Date.now() };
}
