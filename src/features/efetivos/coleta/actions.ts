"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { gruposDetectados, gruposEfetivo, postos } from "@/db/schema";
import { exigirAcesso } from "@/features/auth/queries";
import { ehViolacaoDeUnicidade } from "@/lib/postgres";

import { AREA_EFETIVOS } from "../types";

import { baixarImagemDaMensagem } from "./imagem";
import { idMensagemSchema, ocultarGrupoSchema, salvarGrupoSchema } from "./schema";
import type { AcaoState, GrupoState } from "./types";

/**
 * Escritas da coleta do efetivo pelo WhatsApp. Cada action revalida a entrada
 * com Zod e refaz a checagem de acesso: Server Action e POST publico.
 *
 * So o cadastro dos grupos e escrito por aqui. As mensagens sao gravadas pelo
 * webhook e nunca editadas pela tela — elas sao o registro do que chegou.
 */

const FALHA_GENERICA = "Não foi possível concluir a operação. Tente novamente.";

/**
 * Cadastra ou edita um grupo monitorado. O cadastro tira o grupo da fila dos
 * nao cadastrados na mesma transacao: as proximas mensagens dele ja sao
 * gravadas.
 *
 * O posto novo precisa estar ativo; o que ja estava gravado vale mesmo
 * desativado, como na edicao dos extras — corrigir o nome do grupo nao pode
 * esbarrar num posto que nao tem nada a ver com a correcao.
 */
export async function salvarGrupo(
  _estadoAnterior: GrupoState,
  formData: FormData,
): Promise<GrupoState> {
  await exigirAcesso(AREA_EFETIVOS);

  const resultado = salvarGrupoSchema.safeParse({
    id: String(formData.get("id") ?? ""),
    grupoId: String(formData.get("grupoId") ?? ""),
    nome: String(formData.get("nome") ?? ""),
    postoId: String(formData.get("postoId") ?? ""),
    ativo: formData.get("ativo") === "on",
    observacoesExtracao: String(formData.get("observacoesExtracao") ?? ""),
  });

  if (!resultado.success) {
    return {
      status: "error",
      mensagem: "Confira os campos destacados.",
      erros: z.flattenError(resultado.error).fieldErrors,
    };
  }

  const { id, ...dados } = resultado.data;

  try {
    if (dados.postoId) {
      const [posto] = await db
        .select({ ativo: postos.ativo })
        .from(postos)
        .where(eq(postos.id, dados.postoId))
        .limit(1);

      const [atual] = id
        ? await db
            .select({ postoId: gruposEfetivo.postoId })
            .from(gruposEfetivo)
            .where(eq(gruposEfetivo.id, id))
            .limit(1)
        : [];

      if (!posto || (!posto.ativo && atual?.postoId !== dados.postoId)) {
        return {
          status: "error",
          mensagem: "Confira os campos destacados.",
          erros: { postoId: ["Escolha um posto ativo"] },
        };
      }
    }

    const gravado = await db.transaction(async (tx) => {
      const linhas = id
        ? await tx
            .update(gruposEfetivo)
            .set(dados)
            .where(eq(gruposEfetivo.id, id))
            .returning({ id: gruposEfetivo.id })
        : await tx.insert(gruposEfetivo).values(dados).returning({ id: gruposEfetivo.id });

      await tx.delete(gruposDetectados).where(eq(gruposDetectados.grupoId, dados.grupoId));

      return linhas.length > 0;
    });

    if (!gravado) {
      return { status: "error", mensagem: "O grupo não existe mais. Recarregue a tela." };
    }
  } catch (erro) {
    if (ehViolacaoDeUnicidade(erro)) {
      return {
        status: "error",
        mensagem: "Confira os campos destacados.",
        erros: { grupoId: ["Este grupo já está cadastrado"] },
      };
    }

    console.error("Falha ao salvar grupo de efetivo", erro);
    return { status: "error", mensagem: FALHA_GENERICA };
  }

  refresh();

  return {
    status: "success",
    mensagem: !id
      ? `Grupo ${dados.nome} cadastrado.`
      : dados.ativo
        ? `Grupo ${dados.nome} salvo.`
        : `Grupo ${dados.nome} desativado: as mensagens novas não são guardadas.`,
  };
}

/** Tira da fila dos nao cadastrados (ou devolve a ela) um grupo que nao vai ser acompanhado. */
export async function definirGrupoOculto(
  _estadoAnterior: AcaoState,
  formData: FormData,
): Promise<AcaoState> {
  await exigirAcesso(AREA_EFETIVOS);

  const resultado = ocultarGrupoSchema.safeParse({
    grupoId: formData.get("grupoId"),
    oculto: formData.get("oculto"),
  });

  if (!resultado.success) {
    return { status: "error", mensagem: "Grupo inválido." };
  }

  const { grupoId, oculto } = resultado.data;

  try {
    await db.update(gruposDetectados).set({ oculto }).where(eq(gruposDetectados.grupoId, grupoId));
  } catch (erro) {
    console.error("Falha ao ocultar grupo detectado", erro);
    return { status: "error", mensagem: FALHA_GENERICA };
  }

  refresh();

  return { status: "success", mensagem: oculto ? "Grupo ignorado." : "Grupo de volta à fila." };
}

/**
 * Tenta de novo o download da imagem de uma mensagem. So funciona enquanto o
 * link da Z-API valer — e e por isso que o webhook baixa na hora.
 */
export async function baixarImagemDeNovo(
  _estadoAnterior: AcaoState,
  formData: FormData,
): Promise<AcaoState> {
  await exigirAcesso(AREA_EFETIVOS);

  const id = idMensagemSchema.safeParse(formData.get("mensagemId"));

  if (!id.success) {
    return { status: "error", mensagem: "Mensagem inválida." };
  }

  const resultado = await baixarImagemDaMensagem(id.data);

  refresh();

  return resultado.ok
    ? { status: "success", mensagem: "Imagem baixada." }
    : { status: "error", mensagem: resultado.erro };
}
