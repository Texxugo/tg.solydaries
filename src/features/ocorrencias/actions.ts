"use server";

import { and, count, eq, inArray, max, notInArray } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { ocorrenciaEvidencias, ocorrencias, postos } from "@/db/schema";
import { exigirAcesso } from "@/features/auth/queries";
import { formatarData, formatarPeriodo } from "@/features/competencias/periodo";
import { competenciaDeEscrita } from "@/features/competencias/queries";

import { lerEvidenciasEnviadas } from "./evidencias";
import { MAXIMO_DE_EVIDENCIAS } from "./evidencias-regras";
import { excluirOcorrenciaSchema, salvarOcorrenciaSchema } from "./schema";
import {
  AREA_OCORRENCIAS,
  type CampoDaOcorrencia,
  type ExcluirOcorrenciaState,
  type SalvarOcorrenciaState,
} from "./types";

/**
 * Escritas do modulo de ocorrencias.
 *
 * Server Actions sao endpoints POST publicos: cada uma revalida a entrada com
 * Zod, refaz a checagem de acesso e — porque a ocorrencia e dado datado —
 * comeca por `competenciaDeEscrita()`. A data e conferida contra o periodo,
 * e e isso que impede uma tela aberta antes de a consulta ser encerrada de
 * gravar na competencia errada (a action tem data, entao nao precisa do campo
 * escondido `competenciaId`).
 *
 * Nenhuma action gera o memorando: ele e consequencia do que fica gravado, e
 * sai a cada download (`documento.ts`).
 */

const FALHA_GENERICA = "Nao foi possivel concluir a operacao. Tente novamente.";

type Recusa = { campo: CampoDaOcorrencia | null; mensagem: string };

function erro(recusa: Recusa): SalvarOcorrenciaState {
  return recusa.campo
    ? {
        status: "error",
        mensagem: "Confira os campos destacados.",
        erros: { [recusa.campo]: [recusa.mensagem] },
      }
    : { status: "error", mensagem: recusa.mensagem };
}

/**
 * Registra ou atualiza uma ocorrencia — com `ocorrenciaId`, edita.
 *
 * Uma action so para as duas, como nas movimentacoes: o modal e um so e os
 * campos sao os mesmos. As evidencias gravadas ficam, salvo as marcadas para
 * sair, e as novas entram depois delas, na ordem em que foram anexadas.
 */
export async function salvarOcorrencia(
  _estadoAnterior: SalvarOcorrenciaState,
  formData: FormData,
): Promise<SalvarOcorrenciaState> {
  const usuario = await exigirAcesso(AREA_OCORRENCIAS);

  const escrita = await competenciaDeEscrita();

  if (!escrita.ok) {
    return { status: "error", mensagem: escrita.mensagem };
  }

  const texto = (campo: string) => String(formData.get(campo) ?? "");

  const resultado = salvarOcorrenciaSchema.safeParse({
    ocorrenciaId: texto("ocorrenciaId"),
    postoId: texto("postoId"),
    data: texto("data"),
    assunto: texto("assunto"),
    descricao: texto("descricao"),
    removerEvidencias: formData.getAll("removerEvidencias").map(String),
  });

  if (!resultado.success) {
    return {
      status: "error",
      mensagem: "Confira os campos destacados.",
      erros: z.flattenError(resultado.error).fieldErrors,
    };
  }

  const dados = resultado.data;
  const { competencia } = escrita;

  // A ocorrencia pertence ao periodo em que o dia caiu: gravar 21/09 dentro de
  // agosto a esconderia de setembro para sempre.
  if (dados.data < competencia.dataInicio || dados.data > competencia.dataFim) {
    return erro({
      campo: "data",
      mensagem: `A competencia em vigor vai de ${formatarPeriodo(competencia.dataInicio, competencia.dataFim)}`,
    });
  }

  const leitura = await lerEvidenciasEnviadas(formData);

  if (!leitura.ok) {
    return erro({ campo: "evidencias", mensagem: leitura.mensagem });
  }

  try {
    const gravado = await db.transaction(async (tx): Promise<Recusa | { id: string }> => {
      let postoAtual: string | null = null;
      let evidenciasQueFicam = 0;
      let proximaOrdem = 0;

      if (dados.ocorrenciaId) {
        // A competencia no filtro impede editar, por um id postado na mao, uma
        // ocorrencia que a competencia em vigor nem mostra.
        const [atual] = await tx
          .select({ id: ocorrencias.id, postoId: ocorrencias.postoId })
          .from(ocorrencias)
          .where(
            and(
              eq(ocorrencias.id, dados.ocorrenciaId),
              eq(ocorrencias.competenciaId, competencia.id),
            ),
          )
          .for("update");

        if (!atual) {
          return { campo: null, mensagem: "Ocorrencia nao encontrada nesta competencia." };
        }

        postoAtual = atual.postoId;

        // Conta sem apagar: a recusa devolvida daqui de dentro **nao** desfaz a
        // transacao (so uma excecao desfaz), entao nenhuma escrita acontece
        // antes de a ultima conferencia passar.
        const [{ quantas }] = await tx
          .select({ quantas: count() })
          .from(ocorrenciaEvidencias)
          .where(
            and(
              eq(ocorrenciaEvidencias.ocorrenciaId, atual.id),
              dados.removerEvidencias.length > 0
                ? notInArray(ocorrenciaEvidencias.id, dados.removerEvidencias)
                : undefined,
            ),
          );

        const [{ ultima }] = await tx
          .select({ ultima: max(ocorrenciaEvidencias.ordem) })
          .from(ocorrenciaEvidencias)
          .where(eq(ocorrenciaEvidencias.ocorrenciaId, atual.id));

        evidenciasQueFicam = quantas;
        proximaOrdem = (ultima ?? -1) + 1;
      }

      if (evidenciasQueFicam + leitura.evidencias.length > MAXIMO_DE_EVIDENCIAS) {
        return {
          campo: "evidencias",
          mensagem: `Uma ocorrencia aceita no maximo ${MAXIMO_DE_EVIDENCIAS} evidencias — ja ha ${evidenciasQueFicam}.`,
        };
      }

      // Posto novo precisa estar ativo; o que ja estava gravado vale mesmo
      // desativado depois — corrigir a descricao de uma ocorrencia antiga nao
      // pode esbarrar no encerramento do contrato. Mesma folga da edicao de
      // extras.
      const [posto] = await tx
        .select({ id: postos.id, ativo: postos.ativo })
        .from(postos)
        .where(eq(postos.id, dados.postoId));

      if (!posto || (!posto.ativo && posto.id !== postoAtual)) {
        return { campo: "postoId", mensagem: "Posto nao encontrado ou inativo" };
      }

      let ocorrenciaId: string;

      if (dados.ocorrenciaId) {
        ocorrenciaId = dados.ocorrenciaId;

        await tx
          .update(ocorrencias)
          .set({
            postoId: dados.postoId,
            data: dados.data,
            assunto: dados.assunto,
            descricao: dados.descricao,
          })
          .where(eq(ocorrencias.id, ocorrenciaId));

        // So sai evidencia desta ocorrencia: um id de outra, postado na mao,
        // simplesmente nao casa.
        if (dados.removerEvidencias.length > 0) {
          await tx
            .delete(ocorrenciaEvidencias)
            .where(
              and(
                eq(ocorrenciaEvidencias.ocorrenciaId, ocorrenciaId),
                inArray(ocorrenciaEvidencias.id, dados.removerEvidencias),
              ),
            );
        }
      } else {
        const [criada] = await tx
          .insert(ocorrencias)
          .values({
            competenciaId: competencia.id,
            postoId: dados.postoId,
            data: dados.data,
            assunto: dados.assunto,
            descricao: dados.descricao,
            registradoPorId: usuario.id,
          })
          .returning({ id: ocorrencias.id });

        ocorrenciaId = criada.id;
      }

      if (leitura.evidencias.length > 0) {
        await tx.insert(ocorrenciaEvidencias).values(
          leitura.evidencias.map((evidencia, indice) => ({
            ...evidencia,
            ocorrenciaId,
            ordem: proximaOrdem + indice,
            enviadoPorId: usuario.id,
          })),
        );
      }

      return { id: ocorrenciaId };
    });

    if ("campo" in gravado) {
      return erro(gravado);
    }

    refresh();

    return {
      status: "success",
      mensagem: `Ocorrencia de ${formatarData(dados.data)} ${dados.ocorrenciaId ? "atualizada" : "registrada"}.`,
      ocorrenciaId: gravado.id,
    };
  } catch (falha) {
    console.error("Falha ao salvar ocorrencia", falha);
    return { status: "error", mensagem: FALHA_GENERICA };
  }
}

/**
 * Apaga uma ocorrencia, com as evidencias (`cascade`).
 *
 * Existe pela mesma razao da exclusao da movimentacao: e uma **entrada**, e a
 * ocorrencia lancada no posto errado continuaria la enquanto a linha existisse.
 */
export async function excluirOcorrencia(
  _estadoAnterior: ExcluirOcorrenciaState,
  formData: FormData,
): Promise<ExcluirOcorrenciaState> {
  await exigirAcesso(AREA_OCORRENCIAS);

  const escrita = await competenciaDeEscrita();

  if (!escrita.ok) {
    return { status: "error", mensagem: escrita.mensagem };
  }

  const resultado = excluirOcorrenciaSchema.safeParse({
    ocorrenciaId: formData.get("ocorrenciaId"),
  });

  if (!resultado.success) {
    return { status: "error", mensagem: "Ocorrencia invalida." };
  }

  try {
    const apagadas = await db
      .delete(ocorrencias)
      .where(
        and(
          eq(ocorrencias.id, resultado.data.ocorrenciaId),
          eq(ocorrencias.competenciaId, escrita.competencia.id),
        ),
      )
      .returning({ id: ocorrencias.id });

    if (apagadas.length === 0) {
      return { status: "error", mensagem: "Ocorrencia nao encontrada nesta competencia." };
    }
  } catch (falha) {
    console.error("Falha ao excluir ocorrencia", falha);
    return { status: "error", mensagem: FALHA_GENERICA };
  }

  refresh();

  return { status: "success", mensagem: "Ocorrencia excluida." };
}
