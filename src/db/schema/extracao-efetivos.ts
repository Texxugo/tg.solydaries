import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { gruposEfetivo, mensagensEfetivo } from "./coleta-efetivos";
import { efetivoTipos, efetivos, locais } from "./efetivos";
import { funcionarios } from "./funcionarios";
import { postos } from "./postos";
import { freelancers } from "./preenchimento";
import { usuarios } from "./usuarios";

/**
 * A extracao do efetivo das mensagens dos grupos (fase 2): o job junta as
 * mensagens de um grupo num dia, pede ao Claude que as leia e grava o que ele
 * entendeu como **relatorios a confirmar**. Nada daqui vira lancamento em
 * `efetivos` sozinho — a confirmacao e da fase 3.
 */

/**
 * `em_andamento` enquanto a chamada ao Claude nao volta. O indice parcial unico
 * deixa so uma por grupo e dia nesse estado: e ele que impede duas execucoes do
 * job (o cron e o botao, ou dois crons sobrepostos) de lerem o mesmo dia ao
 * mesmo tempo e gravarem duas vezes.
 */
export const extracaoEfetivoStatusEnum = pgEnum("extracao_efetivo_status", [
  "em_andamento",
  "concluida",
  "erro",
]);

/**
 * Uma leitura das mensagens de um grupo num dia.
 *
 * O **dia** e o do envio, no fuso do portal — e nao a data que o relatorio diz,
 * que pode ser de outro dia (o lider que manda o efetivo de ontem). E por ele
 * que a extracao seguinte do mesmo dia substitui esta.
 *
 * A resposta do Claude fica inteira em `resposta`, como veio, antes de qualquer
 * conferencia: e ela que permite rever por que um relatorio saiu como saiu, e e
 * o material da fase 4 (as correcoes viram exemplos). Os ids dela sao os
 * **numeros da chamada** (o catalogo e numerado a cada execucao), e nao uuids —
 * a traducao para uuid esta nas linhas de `relatorios_efetivo`.
 */
export const extracoesEfetivo = pgTable(
  "extracoes_efetivo",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    grupoEfetivoId: uuid("grupo_efetivo_id")
      .notNull()
      .references(() => gruposEfetivo.id, { onDelete: "restrict" }),
    dia: date("dia", { mode: "string" }).notNull(),
    status: extracaoEfetivoStatusEnum("status").notNull().default("em_andamento"),
    /** Quantas mensagens entraram na leitura. */
    mensagens: integer("mensagens").notNull(),
    /** O modelo pedido; `modelo_resposta` e o que respondeu (pode ser o de fallback). */
    modelo: text("modelo").notNull(),
    modeloResposta: text("modelo_resposta"),
    resposta: jsonb("resposta"),
    erro: text("erro"),
    tokensEntrada: integer("tokens_entrada"),
    tokensSaida: integer("tokens_saida"),
    tokensCacheLeitura: integer("tokens_cache_leitura"),
    tokensCacheEscrita: integer("tokens_cache_escrita"),
    /** Quem pediu pelo botao "Extrair agora"; nulo e o job. */
    solicitadaPor: uuid("solicitada_por").references(() => usuarios.id, { onDelete: "set null" }),
    iniciadaEm: timestamp("iniciada_em", { withTimezone: true }).notNull().defaultNow(),
    concluidaEm: timestamp("concluida_em", { withTimezone: true }),
  },
  (tabela) => [
    index("extracoes_efetivo_grupo_dia").on(tabela.grupoEfetivoId, tabela.dia),
    uniqueIndex("extracoes_efetivo_uma_em_andamento")
      .on(tabela.grupoEfetivoId, tabela.dia)
      .where(sql`${tabela.status} = 'em_andamento'`),
  ],
);

/**
 * `a_confirmar` e como todo relatorio nasce. `substituido` e o relatorio que
 * ainda nao tinha sido confirmado quando o mesmo grupo e dia foram lidos de
 * novo (mensagem nova, mensagem editada, "Extrair agora"): a leitura nova e a
 * que vale, e a velha fica para consulta. `confirmado` e `descartado` sao da
 * fase 3.
 */
export const relatorioEfetivoStatusEnum = pgEnum("relatorio_efetivo_status", [
  "a_confirmar",
  "confirmado",
  "descartado",
  "substituido",
]);

export const relatorioEfetivoPeriodoEnum = pgEnum("relatorio_efetivo_periodo", [
  "diurno",
  "noturno",
]);

/** O papel de quem o relatorio lista sem horario. */
export type PapelNaLideranca = "lider" | "supervisor";

/**
 * Lider e supervisor citados no relatorio. `pessoa` e o par `f:`/`l:` de quem
 * casou com o cadastro, ou `null`. E so leitura para a tela de revisao — nao
 * vira lancamento —, por isso `jsonb`, e nao tabela.
 */
export type LiderancaExtraida = {
  papel: PapelNaLideranca;
  nome: string;
  pessoa: string | null;
};

/**
 * Um relatorio extraido: um posto numa data, como uma **mensagem** o descreveu.
 *
 * Relatorios de mensagens diferentes nao se juntam, mesmo com o mesmo posto e
 * data: a segunda mensagem pode ser a correcao da primeira ou outra pessoa na
 * mesma vaga, e quem decide e a revisao (o alerta diz qual e a duvida).
 */
export const relatoriosEfetivo = pgTable(
  "relatorios_efetivo",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    extracaoId: uuid("extracao_id")
      .notNull()
      .references(() => extracoesEfetivo.id, { onDelete: "cascade" }),
    /** A mensagem de onde o relatorio saiu; nulo se o Claude citou uma que nao existia. */
    mensagemId: uuid("mensagem_id").references(() => mensagensEfetivo.id, {
      onDelete: "restrict",
    }),
    ordem: integer("ordem").notNull(),
    postoTexto: text("posto_texto"),
    postoId: uuid("posto_id").references(() => postos.id, { onDelete: "restrict" }),
    cidade: text("cidade"),
    data: date("data", { mode: "string" }).notNull(),
    dataInferida: boolean("data_inferida").notNull().default(false),
    periodo: relatorioEfetivoPeriodoEnum("periodo"),
    lideranca: jsonb("lideranca").$type<LiderancaExtraida[]>().notNull().default([]),
    alertas: text("alertas")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: relatorioEfetivoStatusEnum("status").notNull().default("a_confirmar"),
    /**
     * Quem confirmou ou descartou na revisao, e quando. Nulos enquanto
     * `a_confirmar` — e no `substituido`, que e o job, e nao uma pessoa.
     */
    revisadoPor: uuid("revisado_por").references(() => usuarios.id, { onDelete: "set null" }),
    revisadoEm: timestamp("revisado_em", { withTimezone: true }),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
  },
  (tabela) => [
    index("relatorios_efetivo_extracao").on(tabela.extracaoId),
    // A fila da revisao (fase 3).
    index("relatorios_efetivo_a_confirmar")
      .on(tabela.data)
      .where(sql`${tabela.status} = 'a_confirmar'`),
  ],
);

export const efetivoExtraidoExcecaoEnum = pgEnum("efetivo_extraido_excecao", [
  "cobertura",
  "ft",
  "troca",
  "sem_cobertura",
]);

export const efetivoExtraidoConfiancaEnum = pgEnum("efetivo_extraido_confianca", [
  "alta",
  "media",
  "baixa",
]);

/**
 * Uma linha do relatorio: quem, em que local, em que horario e com que excecao
 * — o rascunho de um lancamento de `efetivos`.
 *
 * Os textos (`*_texto`) ficam ao lado dos ids: o que o lider escreveu e o que o
 * Claude achou que era. Sem o texto a revisao nao teria como conferir o
 * casamento, e o id nulo nao diria o que faltou casar.
 *
 * Horario anulavel, ao contrario do lancamento: "registro sem horario" e um
 * alerta, e nao motivo para perder a linha. Entrada igual a saida tambem passa
 * — e a revisao que a corrige; o `check` de `efetivos` continua barrando na
 * gravacao do lancamento.
 */
export const efetivosExtraidos = pgTable(
  "efetivos_extraidos",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    relatorioId: uuid("relatorio_id")
      .notNull()
      .references(() => relatoriosEfetivo.id, { onDelete: "cascade" }),
    ordem: integer("ordem").notNull(),
    localTexto: text("local_texto"),
    localId: uuid("local_id").references(() => locais.id, { onDelete: "restrict" }),
    vaga: text("vaga"),
    funcionarioTexto: text("funcionario_texto").notNull(),
    funcionarioId: uuid("funcionario_id").references(() => funcionarios.id, {
      onDelete: "restrict",
    }),
    freelancerId: uuid("freelancer_id").references(() => freelancers.id, { onDelete: "restrict" }),
    possivelFreelancer: boolean("possivel_freelancer").notNull().default(false),
    horaEntrada: time("hora_entrada"),
    horaSaida: time("hora_saida"),
    escala: text("escala"),
    excecao: efetivoExtraidoExcecaoEnum("excecao"),
    excecaoTipoId: uuid("excecao_tipo_id").references(() => efetivoTipos.id, {
      onDelete: "restrict",
    }),
    excecaoCobrindo: text("excecao_cobrindo"),
    excecaoTextoOriginal: text("excecao_texto_original"),
    confianca: efetivoExtraidoConfiancaEnum("confianca").notNull(),
    /**
     * O lancamento em que este registro virou na confirmacao. Nulo no registro
     * desmarcado (nao era efetivo), no que ja estava lancado e no relatorio que
     * nao foi confirmado. E o par "o que o Claude leu" x "o que se gravou" que
     * a fase 4 usa como correcao. `set null`: apagar o lancamento depois nao
     * apaga o que foi extraido.
     */
    efetivoId: uuid("efetivo_id").references(() => efetivos.id, { onDelete: "set null" }),
  },
  (tabela) => [
    index("efetivos_extraidos_relatorio").on(tabela.relatorioId),
    check(
      "efetivos_extraidos_uma_pessoa",
      sql`${tabela.funcionarioId} is null or ${tabela.freelancerId} is null`,
    ),
    // Os detalhes da excecao so existem com ela.
    check(
      "efetivos_extraidos_detalhe_da_excecao",
      sql`${tabela.excecao} is not null or (${tabela.excecaoTipoId} is null and ${tabela.excecaoCobrindo} is null)`,
    ),
  ],
);

export type ExtracaoEfetivo = typeof extracoesEfetivo.$inferSelect;
export type ExtracaoEfetivoStatus = (typeof extracaoEfetivoStatusEnum.enumValues)[number];
export type RelatorioEfetivo = typeof relatoriosEfetivo.$inferSelect;
export type RelatorioEfetivoStatus = (typeof relatorioEfetivoStatusEnum.enumValues)[number];
export type RelatorioEfetivoPeriodo = (typeof relatorioEfetivoPeriodoEnum.enumValues)[number];
export type EfetivoExtraido = typeof efetivosExtraidos.$inferSelect;
export type EfetivoExtraidoExcecao = (typeof efetivoExtraidoExcecaoEnum.enumValues)[number];
export type EfetivoExtraidoConfianca = (typeof efetivoExtraidoConfiancaEnum.enumValues)[number];
