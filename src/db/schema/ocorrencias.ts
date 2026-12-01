import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

import { bytea } from "./colunas";
import { competencias } from "./competencias";
import { postos } from "./postos";
import { usuarios } from "./usuarios";

/**
 * Uma ocorrencia operacional: o que fugiu do esperado num posto — o assunto, o
 * ocorrido descrito e os prints que o comprovam. E dela que sai o memorando em
 * Word, gerado a cada download.
 *
 * **Dado datado**, como movimentacoes e extras: toda leitura filtra por
 * `competenciaEmVigor()` e toda escrita comeca por `competenciaDeEscrita()`. A
 * competencia sai da **data** da ocorrencia, e a action recusa dia fora do
 * periodo.
 *
 * Nao confundir com a ocorrencia do ponto (`ponto/pendencias`): aquela e a
 * divergencia calculada das batidas contra a escala, e nao tem tabela. Esta e
 * um **registro** escrito por alguem, e nao alimenta nem e alimentada por nada.
 *
 * **O memorando nao e coluna.** Ele e consequencia do que esta aqui — guarda-lo
 * criaria a versao velha do documento no dia em que a descricao fosse
 * corrigida.
 */
export const ocorrencias = pgTable(
  "ocorrencias",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    competenciaId: uuid("competencia_id")
      .notNull()
      .references(() => competencias.id, { onDelete: "restrict" }),
    /** `restrict`: o posto explica a ocorrencia, e posto se desativa, nao se apaga. */
    postoId: uuid("posto_id")
      .notNull()
      .references(() => postos.id, { onDelete: "restrict" }),
    /** `date` em `mode: "string"`, pelo mesmo motivo das datas de `competencias`. */
    data: date("data", { mode: "string" }).notNull(),
    /** O "ASSUNTO:" do memorando. */
    assunto: text("assunto").notNull(),
    descricao: text("descricao").notNull(),
    /** `set null`: o registro aconteceu mesmo que a conta suma depois. */
    registradoPorId: uuid("registrado_por_id").references(() => usuarios.id, {
      onDelete: "set null",
    }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (tabela) => [
    // Como a lista consulta: as da competencia, do dia mais recente para o mais antigo.
    index("ocorrencias_competencia_idx").on(tabela.competenciaId, tabela.data),
    index("ocorrencias_posto_idx").on(tabela.postoId),
    check("ocorrencias_assunto_preenchido", sql`length(btrim(assunto)) > 0`),
    check("ocorrencias_descricao_preenchida", sql`length(btrim(descricao)) > 0`),
  ],
);

/**
 * Um print anexado como evidencia da ocorrencia.
 *
 * **O arquivo mora no banco** (`bytea`), como os documentos das movimentacoes e
 * pelas mesmas razoes: vai no backup, sai junto com a ocorrencia (`cascade`) e
 * nao depende de pasta que o deploy precisaria preservar.
 *
 * So JPEG e PNG, conferidos pelos primeiros bytes: a evidencia entra **dentro**
 * do `.docx`, e e o que o Word desenha. Sem a coluna de compressao das
 * movimentacoes — os dois formatos ja chegam comprimidos, e o gzip nao ganharia
 * nada. Largura e altura sao lidas do cabecalho do arquivo no envio, porque o
 * documento precisa delas para desenhar a imagem sem distorcer.
 */
export const ocorrenciaEvidencias = pgTable(
  "ocorrencia_evidencias",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    ocorrenciaId: uuid("ocorrencia_id")
      .notNull()
      .references(() => ocorrencias.id, { onDelete: "cascade" }),
    /** O nome com que o arquivo foi enviado — e a legenda dele no memorando. */
    nome: text("nome").notNull(),
    /** `image/jpeg` ou `image/png`, conferido pelos primeiros bytes no servidor. */
    tipoMime: text("tipo_mime").notNull(),
    largura: integer("largura").notNull(),
    altura: integer("altura").notNull(),
    tamanho: integer("tamanho").notNull(),
    /** A ordem no memorando: a mesma em que foram anexadas. */
    ordem: smallint("ordem").notNull(),
    conteudo: bytea("conteudo").notNull(),
    enviadoPorId: uuid("enviado_por_id").references(() => usuarios.id, { onDelete: "set null" }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabela) => [
    index("ocorrencia_evidencias_ocorrencia_idx").on(tabela.ocorrenciaId, tabela.ordem),
    check("ocorrencia_evidencias_tipo_valido", sql`tipo_mime in ('image/jpeg', 'image/png')`),
    check(
      "ocorrencia_evidencias_tamanho_valido",
      sql`largura > 0 and altura > 0 and tamanho > 0 and tamanho = octet_length(conteudo)`,
    ),
  ],
);

export type Ocorrencia = typeof ocorrencias.$inferSelect;
