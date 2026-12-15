import { z } from "zod";

import { ehDataValida } from "@/features/competencias/periodo";
import { horaSchema, pessoaSchema } from "@/features/efetivos/schema";
import { lerColaborador } from "@/features/extras/colaborador";

import { MAXIMO_DA_REVISAO, STATUS_DA_FILA } from "./types";

/**
 * Entradas da revisao. As actions sao POST publico: o formulario ja vem
 * preenchido pelo servidor, mas o que chega e conferido de novo como no
 * lancamento um a um.
 */

export const cabecalhoDaRevisaoSchema = z.object({
  relatorioId: z.uuid("Relatório inválido"),
  data: z.string().refine(ehDataValida, "Data inválida"),
  postoId: z.uuid("Escolha o posto"),
});

const uuidOuNulo = (mensagem: string) =>
  z
    .string()
    .nullish()
    .transform((valor) => valor || null)
    .pipe(z.uuid(mensagem).nullable());

/**
 * Uma linha marcada. Cada linha e lida sozinha (`safeParse` por linha), para o
 * erro voltar na linha certa — e a `chave` e so o endereco dele.
 */
export const linhaDaRevisaoSchema = z
  .object({
    chave: z.string().max(64),
    extraidoId: uuidOuNulo("Registro inválido"),
    pessoa: z.string().min(1, "Escolha a pessoa").pipe(pessoaSchema),
    localId: z.string().min(1, "Escolha o local").pipe(z.uuid("Local inválido")),
    entrada: horaSchema,
    saida: horaSchema,
    tipoId: uuidOuNulo("Tipo de exceção inválido"),
    contraparte: z
      .string()
      .nullish()
      .transform((valor) => (valor ? lerColaborador(valor) : null)),
    postoOrigemId: uuidOuNulo("Posto inválido"),
    observacao: z
      .string()
      .nullish()
      .transform((valor) => valor?.trim() || null)
      .pipe(z.string().max(280, "A observação pode ter no máximo 280 caracteres").nullable()),
  })
  .refine((linha) => linha.entrada !== linha.saida, {
    path: ["saida"],
    message: "A saída não pode ser igual à entrada",
  });

export type LinhaConfirmada = z.infer<typeof linhaDaRevisaoSchema>;

export const linhasDaRevisaoSchema = z
  .array(z.unknown())
  .min(1, "Marque ao menos uma linha, ou descarte o relatório")
  .max(MAXIMO_DA_REVISAO, `No maximo ${MAXIMO_DA_REVISAO} linhas por relatorio`);

export const idRelatorioSchema = z.uuid("Relatório inválido");

/** `?status=&pagina=` da fila: valor torto e o padrao. */
export const filtrosDaFilaSchema = z.object({
  status: z.enum(STATUS_DA_FILA).catch("a_confirmar"),
  pagina: z.coerce.number().int().min(1).catch(1),
});
