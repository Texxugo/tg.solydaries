import { z } from "zod";

import { ehDataValida } from "@/features/competencias/periodo";

import { ASSUNTO_MAXIMO, ASSUNTO_MINIMO, DESCRICAO_MAXIMA, DESCRICAO_MINIMA } from "./types";

/**
 * Schemas de entrada do modulo de ocorrencias.
 *
 * Nada aqui toca o banco: se o posto existe e esta ativo, e se a data cai na
 * competencia, sao perguntas da action. As evidencias tambem nao passam por
 * aqui — sao `File`, e quem as confere e `evidencias.ts`.
 */

export const idOcorrenciaSchema = z.uuid("Ocorrencia invalida");

/**
 * Texto de `<textarea>` ou `<input>`: o CRLF vira LF (o `<textarea>` posta
 * CRLF, e o texto gravado teria `\r` que ninguem digitou) e as pontas saem.
 */
function texto(minimo: number, maximo: number, vazio: string, longo: string) {
  return z
    .string()
    .transform((valor) => valor.replaceAll("\r\n", "\n").trim())
    .pipe(z.string().min(minimo, vazio).max(maximo, longo));
}

export const salvarOcorrenciaSchema = z.object({
  /** Vazio no registro; o id na edicao. */
  ocorrenciaId: z
    .string()
    .trim()
    .transform((valor) => valor || null)
    .pipe(idOcorrenciaSchema.nullable()),
  postoId: z.uuid("Escolha o posto"),
  data: z.string().trim().refine(ehDataValida, "Informe a data do ocorrido"),
  assunto: texto(
    ASSUNTO_MINIMO,
    ASSUNTO_MAXIMO,
    "Informe o assunto",
    `O assunto pode ter no maximo ${ASSUNTO_MAXIMO} caracteres`,
  )
    // O assunto e uma linha do memorando: quebra de linha nao tem onde caber.
    .transform((valor) => valor.replace(/\s+/g, " ")),
  descricao: texto(
    DESCRICAO_MINIMA,
    DESCRICAO_MAXIMA,
    "Descreva o ocorrido",
    `A descricao pode ter no maximo ${DESCRICAO_MAXIMA} caracteres`,
  ),
  /** Evidencias ja gravadas que a edicao tira. Nunca usado no registro. */
  removerEvidencias: z.array(z.uuid()),
});

export const excluirOcorrenciaSchema = z.object({ ocorrenciaId: idOcorrenciaSchema });

/**
 * Os filtros da lista, lidos de uma vez dos `searchParams`. Cada campo com o
 * proprio `catch`, como em extras e movimentacoes: filtro torto e "sem esse
 * filtro", e um recusado nao derruba os outros.
 */
export const filtrosOcorrenciasSchema = z
  .object({
    busca: z.string().trim().max(80).catch(""),
    posto: z.uuid().nullable().catch(null),
    pagina: z.coerce.number().int().min(1).catch(1),
  })
  .transform(({ posto, ...resto }) => ({ ...resto, postoId: posto }));
