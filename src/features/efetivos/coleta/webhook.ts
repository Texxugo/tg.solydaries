import { z } from "zod";

import type { MensagemEfetivoTipo } from "@/db/schema";
import { digitosDoTelefone } from "@/features/funcionarios/telefone";

/**
 * A leitura de uma mensagem de grupo no webhook "Ao receber" da Z-API.
 *
 * Modulo puro, como `ponto/atendimento/webhook.ts`: o corpo chega de fora, passa
 * pelo Zod e o que nao e uma mensagem recebida num grupo e **ignorado**, com o
 * motivo — nunca lanca. Os dois leitores dividem o mesmo webhook: este fica com
 * o que tem `isGroup`, o do chatbot com o resto.
 *
 * O schema so exige o que a coleta precisa para gravar (`messageId` e o grupo
 * em `phone`). Todo o resto e opcional e solto, porque o payload inteiro e
 * guardado: um campo que a Z-API passar a mandar diferente nao derruba a coleta,
 * e continua la para ser lido depois.
 */

const midiaSchema = z
  .object({
    imageUrl: z.string().nullish(),
    documentUrl: z.string().nullish(),
    caption: z.string().nullish(),
    mimeType: z.string().nullish(),
  })
  .nullish();

const payloadSchema = z.object({
  type: z.string().optional(),
  instanceId: z.string().optional(),
  messageId: z.string().trim().min(1),
  /** Num grupo, e o id do grupo (`120363...-group`), e nao o de quem mandou. */
  phone: z.string().trim().min(1),
  isGroup: z.boolean().optional().default(false),
  fromMe: z.boolean().optional().default(false),
  isNewsletter: z.boolean().optional().default(false),
  broadcast: z.boolean().optional().default(false),
  isEdit: z.boolean().optional().default(false),
  /** Milissegundos desde a epoca, no relogio do WhatsApp. */
  momment: z.number().optional(),
  chatName: z.string().nullish(),
  participantPhone: z.string().nullish(),
  senderName: z.string().nullish(),
  text: z.object({ message: z.string().nullish() }).nullish(),
  image: midiaSchema,
  document: midiaSchema,
});

export type MensagemDeGrupo = {
  instanceId: string | null;
  messageId: string;
  grupoId: string;
  /** O nome do grupo no WhatsApp, quando a Z-API manda. */
  grupoNome: string | null;
  remetenteTelefone: string | null;
  remetenteNome: string | null;
  tipo: MensagemEfetivoTipo;
  /** O texto, ou a legenda da imagem. */
  texto: string | null;
  /** O link de download da imagem, so quando `tipo` e `imagem`. */
  imagemUrl: string | null;
  /** A mensagem e a edicao de outra ja recebida (mesmo `messageId`). */
  editada: boolean;
  enviadaEm: Date;
  /** O corpo inteiro, como chegou. */
  payload: Record<string, unknown>;
};

export type LeituraDeGrupo =
  | { tipo: "mensagem"; mensagem: MensagemDeGrupo }
  /**
   * `rotina` e o descarte de todo dia — o aviso de entrega, o proprio numero
   * falando no grupo —, que nao vai para o log; o resto e o que alguem precisa
   * ver quando a mensagem "nao apareceu".
   */
  | { tipo: "ignorada"; motivo: string; rotina: boolean };

/**
 * O maior texto guardado. Um efetivo colado como tabela tem poucos KB; isto so
 * existe para uma mensagem absurda nao virar uma linha absurda.
 */
export const TEXTO_MAXIMO_DO_GRUPO = 20_000;

/** O evento de mensagem recebida. Os demais (status, entrega, presenca) tem outro `type`. */
const TIPO_RECEBIDA = "ReceivedCallback";

/**
 * O webhook e de grupo? E o que separa a coleta do chatbot, antes de qualquer
 * outra leitura: so o `isGroup` declarado, como a Z-API o manda.
 */
export function ehMensagemDeGrupo(corpo: unknown) {
  return (
    typeof corpo === "object" &&
    corpo !== null &&
    (corpo as Record<string, unknown>).isGroup === true
  );
}

function textoOuNulo(valor: string | null | undefined, maximo: number) {
  const limpo = valor?.trim();
  return limpo ? limpo.slice(0, maximo) : null;
}

export function lerMensagemDeGrupo(corpo: unknown, agora: Date): LeituraDeGrupo {
  const lido = payloadSchema.safeParse(corpo);

  if (!lido.success) {
    return { tipo: "ignorada", motivo: "payload sem messageId ou phone", rotina: false };
  }

  const payload = lido.data;

  if (payload.type && payload.type !== TIPO_RECEBIDA) {
    return { tipo: "ignorada", motivo: `evento ${payload.type}`, rotina: true };
  }

  if (!payload.isGroup || payload.broadcast || payload.isNewsletter) {
    return { tipo: "ignorada", motivo: "nao e mensagem de grupo", rotina: false };
  }

  // O proprio numero falando no grupo (inclusive o que o portal um dia enviar):
  // nao e o efetivo de nenhum lider.
  if (payload.fromMe) {
    return { tipo: "ignorada", motivo: "mensagem enviada pelo proprio numero", rotina: true };
  }

  // O print da planilha chega como imagem; as vezes, como documento com tipo de
  // imagem (quem manda "como arquivo" para nao perder qualidade). Os dois sao o
  // mesmo print.
  const documentoDeImagem =
    payload.document?.documentUrl && payload.document.mimeType?.startsWith("image/")
      ? payload.document
      : null;
  const imagem = payload.image?.imageUrl ? payload.image : null;
  const imagemUrl = imagem?.imageUrl ?? documentoDeImagem?.documentUrl ?? null;

  const textoDaMensagem = textoOuNulo(payload.text?.message, TEXTO_MAXIMO_DO_GRUPO);
  const legenda = textoOuNulo(
    imagem?.caption ?? documentoDeImagem?.caption ?? null,
    TEXTO_MAXIMO_DO_GRUPO,
  );

  const tipo: MensagemEfetivoTipo = imagemUrl ? "imagem" : textoDaMensagem ? "texto" : "outro";

  const telefone = payload.participantPhone ? digitosDoTelefone(payload.participantPhone) : "";

  return {
    tipo: "mensagem",
    mensagem: {
      instanceId: payload.instanceId ?? null,
      messageId: payload.messageId,
      grupoId: payload.phone,
      grupoNome: textoOuNulo(payload.chatName, 200),
      remetenteTelefone: telefone || null,
      remetenteNome: textoOuNulo(payload.senderName, 200),
      tipo,
      texto: tipo === "imagem" ? legenda : textoDaMensagem,
      imagemUrl,
      editada: payload.isEdit,
      enviadaEm: new Date(payload.momment ?? agora.getTime()),
      payload: corpo as Record<string, unknown>,
    },
  };
}
