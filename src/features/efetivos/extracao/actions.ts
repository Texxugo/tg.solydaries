"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";

import { db } from "@/db";
import { gruposEfetivo } from "@/db/schema";
import { exigirAcesso } from "@/features/auth/queries";
import { formatarData } from "@/features/competencias/periodo";

import { AREA_EFETIVOS } from "../types";

import { extracaoLigada, extrairLote } from "./extrair";
import { extrairAgoraSchema } from "./schema";
import type { ExtrairState } from "./types";

/**
 * Le de novo um dia de um grupo, sem esperar o job: depois de corrigir as
 * observacoes do grupo, de baixar uma imagem que faltava ou de um erro que o
 * job nao repete sozinho. Le o dia inteiro, inclusive as mensagens que deram
 * erro, e a leitura nova substitui os relatorios ainda nao confirmados.
 *
 * Grupo desativado tambem pode ser lido: o botao e um gesto, e o job e que
 * pula os desativados.
 */
export async function extrairAgora(
  _estadoAnterior: ExtrairState,
  formData: FormData,
): Promise<ExtrairState> {
  const usuario = await exigirAcesso(AREA_EFETIVOS);

  const entrada = extrairAgoraSchema.safeParse({
    grupoId: formData.get("grupoId"),
    dia: formData.get("dia"),
  });

  if (!entrada.success) {
    return { status: "error", mensagem: "Informe o dia." };
  }

  if (!extracaoLigada()) {
    return { status: "error", mensagem: "Extracao desligada: falta a chave da API do Claude." };
  }

  const [grupo] = await db
    .select({ id: gruposEfetivo.id })
    .from(gruposEfetivo)
    .where(eq(gruposEfetivo.id, entrada.data.grupoId));

  if (!grupo) {
    return { status: "error", mensagem: "Grupo nao encontrado." };
  }

  const resultado = await extrairLote(
    { grupoEfetivoId: grupo.id, dia: entrada.data.dia },
    { solicitadaPor: usuario.id },
  );

  refresh();

  const dia = formatarData(entrada.data.dia);

  switch (resultado.status) {
    case "concluida":
      return {
        status: "success",
        mensagem: `${dia}: ${resultado.relatorios} relatorio(s), ${resultado.registros} registro(s) a confirmar.`,
      };
    case "vazio":
      return {
        status: "error",
        mensagem: `${dia}: nenhuma mensagem com texto ou imagem para ler.`,
      };
    case "ocupado":
      return { status: "error", mensagem: `${dia} ja esta sendo lido. Aguarde e recarregue.` };
    case "erro":
      return { status: "error", mensagem: `${dia}: ${resultado.erro}` };
  }
}
