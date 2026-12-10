import { z } from "zod";

import { ehDataValida } from "@/features/competencias/periodo";

import {
  IDS_STATUS_DA_MENSAGEM,
  NOME_MAXIMO_DO_GRUPO,
  OBSERVACOES_MAXIMAS,
  type FiltrosDeMensagens,
} from "./types";

/**
 * O id do grupo como a Z-API o manda em `phone`: digitos e hifens, com o
 * `-group` dos grupos novos (`120363019502650977-group`) ou o
 * `<criador>-<instante>` dos antigos. Quem cadastra quase sempre copia da lista
 * de grupos detectados; a regra so barra o que claramente nao e um id.
 */
const ID_DO_GRUPO = /^[0-9][0-9-]{4,60}(-group)?$/;

const textoOpcional = (maximo: number, mensagem: string) =>
  z
    .string()
    .trim()
    .max(maximo, mensagem)
    .transform((valor) => valor || null);

export const salvarGrupoSchema = z.object({
  id: z.union([z.uuid(), z.literal("")]).transform((valor) => valor || null),
  grupoId: z
    .string()
    .trim()
    .regex(ID_DO_GRUPO, "Use o id do grupo como a Z-API manda (ex.: 120363019502650977-group)"),
  nome: z
    .string()
    .trim()
    .min(1, "Informe o nome do grupo")
    .max(NOME_MAXIMO_DO_GRUPO, `Ate ${NOME_MAXIMO_DO_GRUPO} caracteres`),
  postoId: z.union([z.uuid(), z.literal("")]).transform((valor) => valor || null),
  ativo: z.boolean(),
  observacoesExtracao: textoOpcional(OBSERVACOES_MAXIMAS, `Ate ${OBSERVACOES_MAXIMAS} caracteres`),
});

export const ocultarGrupoSchema = z.object({
  grupoId: z.string().trim().min(1).max(80),
  oculto: z.enum(["true", "false"]).transform((valor) => valor === "true"),
});

export const idMensagemSchema = z.uuid();

/**
 * Os filtros da lista de mensagens, lidos da URL. Um `catch` por campo, como nos
 * extras: filtro torto e "sem esse filtro", e um recusado nao derruba os outros.
 */
export const filtrosMensagensSchema = z.object({
  data: z.string().refine(ehDataValida).nullable().catch(null),
  status: z.enum(IDS_STATUS_DA_MENSAGEM).nullable().catch(null),
  pagina: z.coerce.number().int().min(1).catch(1),
}) satisfies z.ZodType<FiltrosDeMensagens>;
