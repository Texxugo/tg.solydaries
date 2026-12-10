import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { bytea } from "./colunas";
// Ciclo de imports so dentro de `references(() => ...)`, avaliado depois dos dois modulos.
import { extracoesEfetivo } from "./extracao-efetivos";
import { postos } from "./postos";

/**
 * A coleta do efetivo pelo WhatsApp: os grupos em que os lideres mandam o
 * efetivo do dia e as mensagens que chegaram deles, guardadas como vieram.
 *
 * Esta e a fase 1 (coleta, sem leitura nenhuma). A extracao dos lancamentos a
 * partir do texto ou do print e a revisao humana vem depois, e leem daqui: por
 * isso a mensagem guarda o payload inteiro, a imagem ja baixada e um status que
 * nasce `pendente`.
 */

/**
 * Um grupo do WhatsApp cujas mensagens o portal guarda.
 *
 * Cadastro, e nao dado datado. `grupo_id` e o `phone` que a Z-API manda para o
 * grupo (`120363...-group`), e e por ele que o webhook decide se guarda ou nao a
 * mensagem. O posto e o **padrao** do grupo, e nao uma regra: um grupo pode
 * mandar o efetivo de mais de um posto, e a extracao le o posto da mensagem.
 *
 * Grupo que deixa de ser acompanhado e desativado, e nao apagado: as mensagens
 * dele continuam apontando para ele.
 */
export const gruposEfetivo = pgTable(
  "grupos_efetivo",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    grupoId: text("grupo_id").notNull(),
    nome: text("nome").notNull(),
    postoId: uuid("posto_id").references(() => postos.id, { onDelete: "restrict" }),
    ativo: boolean("ativo").notNull().default(true),
    /**
     * O que quem le as mensagens deste grupo precisa saber ("o lider manda o
     * diurno e o noturno numa mensagem so", "Portaria 2 e a Social"). Vai junto
     * da mensagem para a extracao, na fase 2.
     */
    observacoesExtracao: text("observacoes_extracao"),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull().defaultNow(),
    atualizadoEm: timestamp("atualizado_em", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (tabela) => [
    uniqueIndex("grupos_efetivo_grupo_unico").on(tabela.grupoId),
    index("grupos_efetivo_posto_idx").on(tabela.postoId),
  ],
);

/**
 * Um grupo que mandou mensagem e nao esta cadastrado: a fila do cadastro.
 *
 * Guarda so **que** o grupo existe — nome, quando apareceu e quantas mensagens
 * mandou —, e nunca o conteudo. O numero recebe mensagem de qualquer grupo em
 * que estiver, e guardar a conversa de um grupo que ninguem pediu para
 * acompanhar seria guardar o que ninguem pediu (mesma regra do chatbot com a
 * mensagem sem palavra-chave).
 *
 * Cadastrar o grupo apaga a linha. `oculto` tira da fila o grupo que nunca vai
 * ser cadastrado (o grupo da familia), sem perder a contagem.
 */
export const gruposDetectados = pgTable("grupos_detectados", {
  grupoId: text("grupo_id").primaryKey(),
  nome: text("nome"),
  primeiraMensagemEm: timestamp("primeira_mensagem_em", { withTimezone: true })
    .notNull()
    .defaultNow(),
  ultimaMensagemEm: timestamp("ultima_mensagem_em", { withTimezone: true }).notNull().defaultNow(),
  /** Aproximada: a reentrega da Z-API conta de novo, porque nada da mensagem e guardado. */
  mensagens: integer("mensagens").notNull().default(1),
  oculto: boolean("oculto").notNull().default(false),
});

/** O que chegou: texto, imagem (o print da planilha) ou qualquer outra coisa (audio, figurinha). */
export const mensagemEfetivoTipoEnum = pgEnum("mensagem_efetivo_tipo", [
  "texto",
  "imagem",
  "outro",
]);

/**
 * Em que pe esta a leitura da mensagem. Na fase 1 toda mensagem nasce e fica
 * `pendente`; os demais valores ja existem para a extracao (fase 2) nao pedir
 * migration so para comecar.
 */
export const mensagemEfetivoStatusEnum = pgEnum("mensagem_efetivo_status", [
  "pendente",
  "em_extracao",
  "extraida",
  "ignorada",
  "erro",
]);

/** O download da imagem, feito logo depois de responder a Z-API. */
export const mensagemEfetivoImagemStatusEnum = pgEnum("mensagem_efetivo_imagem_status", [
  "pendente",
  "baixada",
  "falhou",
]);

/**
 * Uma mensagem de um grupo monitorado, guardada como veio.
 *
 * O `payload` e o corpo inteiro do webhook: as colunas sao o que as telas e a
 * extracao leem sempre, e o payload e o que permite reler a mensagem quando o
 * formato da Z-API trouxer algo que ainda nao virou coluna. O `message_id` e
 * unico, e e isso que faz a reentrega da Z-API nao duplicar nada.
 *
 * A imagem e baixada para o banco (`bytea`), como os documentos das
 * movimentacoes: o link da Z-API expira, e no banco ela entra no backup e nao
 * depende de pasta que o deploy precise preservar. `imagem_url` e o link de
 * origem, que vale enquanto a Z-API o mantiver — e o que permite tentar de novo
 * um download que falhou.
 *
 * Nao e dado de competencia: a mensagem vale pelo dia em que chegou, como o
 * lancamento de efetivo que ela vai virar.
 */
export const mensagensEfetivo = pgTable(
  "mensagens_efetivo",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`gen_random_uuid()`),
    messageId: text("message_id").notNull(),
    grupoEfetivoId: uuid("grupo_efetivo_id")
      .notNull()
      .references(() => gruposEfetivo.id, { onDelete: "restrict" }),
    /** So digitos, como a Z-API manda em `participantPhone`. */
    remetenteTelefone: text("remetente_telefone"),
    remetenteNome: text("remetente_nome"),
    /** O texto da mensagem, ou a legenda da imagem. */
    texto: text("texto"),
    /** O texto como chegou na primeira vez, quando a mensagem foi editada depois. */
    textoOriginal: text("texto_original"),
    editadaEm: timestamp("editada_em", { withTimezone: true }),
    tipo: mensagemEfetivoTipoEnum("tipo").notNull(),
    imagemUrl: text("imagem_url"),
    imagem: bytea("imagem"),
    imagemMime: text("imagem_mime"),
    imagemTamanho: integer("imagem_tamanho"),
    imagemStatus: mensagemEfetivoImagemStatusEnum("imagem_status"),
    imagemErro: text("imagem_erro"),
    payload: jsonb("payload").notNull(),
    /** O instante no relogio do WhatsApp (`momment`); sem ele, o da chegada. */
    enviadaEm: timestamp("enviada_em", { withTimezone: true }).notNull(),
    recebidoEm: timestamp("recebido_em", { withTimezone: true }).notNull().defaultNow(),
    status: mensagemEfetivoStatusEnum("status").notNull().default("pendente"),
    /**
     * A ultima extracao que leu a mensagem (fase 2). Uma extracao le o dia
     * inteiro do grupo, e nao so as pendentes: a mensagem das 14h pode corrigir
     * a das 7h, e lida sozinha nao diria isso.
     */
    extracaoId: uuid("extracao_id").references(() => extracoesEfetivo.id, {
      onDelete: "set null",
    }),
  },
  (tabela) => [
    uniqueIndex("mensagens_efetivo_message_unico").on(tabela.messageId),
    // A tela le "as mensagens do grupo, mais recentes primeiro"; a extracao vai
    // ler "as mensagens do grupo no dia".
    index("mensagens_efetivo_grupo_enviada").on(tabela.grupoEfetivoId, tabela.enviadaEm),
    // A fila da extracao.
    index("mensagens_efetivo_pendentes")
      .on(tabela.enviadaEm)
      .where(sql`${tabela.status} = 'pendente'`),
  ],
);

export type GrupoEfetivo = typeof gruposEfetivo.$inferSelect;
export type GrupoDetectado = typeof gruposDetectados.$inferSelect;
export type MensagemEfetivo = typeof mensagensEfetivo.$inferSelect;
export type MensagemEfetivoTipo = (typeof mensagemEfetivoTipoEnum.enumValues)[number];
export type MensagemEfetivoStatus = (typeof mensagemEfetivoStatusEnum.enumValues)[number];
export type MensagemEfetivoImagemStatus =
  (typeof mensagemEfetivoImagemStatusEnum.enumValues)[number];
