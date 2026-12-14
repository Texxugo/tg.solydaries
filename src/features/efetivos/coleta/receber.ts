import "server-only";

import { after } from "next/server";

import { formatoDoPayload } from "@/features/ponto/atendimento/webhook";
import { env } from "@/lib/env";

import { coletarMensagemDeGrupo } from "./coletar";
import { baixarImagemDaMensagem } from "./imagem";
import { lerMensagemDeGrupo } from "./webhook";

/**
 * O ramo de grupo do webhook "Ao receber" da Z-API.
 *
 * A Z-API so tem uma URL "Ao receber" por instancia, entao o webhook e um so
 * (`ponto/atendimento/receber.ts`): ele confere o segredo, le o corpo e, quando
 * a mensagem e de grupo, entrega aqui. O chatbot nunca ve mensagem de grupo, e
 * a coleta nunca ve conversa individual.
 *
 * O status da resposta e a decisao de reentrega da Z-API:
 *
 * - **200** para tudo o que foi gravado, ja estava gravado ou nao e para gravar
 *   (grupo desconhecido, desativado, evento que nao e mensagem). Reentregar
 *   nao mudaria nada.
 * - **500 so quando a gravacao crua falhou** (o banco fora do ar). Ai a
 *   reentrega e o que salva a mensagem, e o `message_id` unico impede que ela
 *   vire duas.
 *
 * O download da imagem roda em `after()`, depois de a resposta sair: falhar
 * nele marca a linha e nao pede reentrega — a mensagem ja esta salva.
 */

export type RespostaDaColeta = { status: number; corpo: Record<string, unknown> };

export async function receberMensagemDeGrupo(corpo: unknown): Promise<RespostaDaColeta> {
  // Desligada, a coleta responde 200 pelo mesmo motivo do chatbot desligado: o
  // que nao vai ser guardado tambem nao precisa voltar.
  if (!env.ZAPI_COLETA_EFETIVOS_ATIVA) {
    return { status: 200, corpo: { resultado: "ignorada", motivo: "coleta desativada" } };
  }

  const leitura = lerMensagemDeGrupo(corpo, new Date());

  if (leitura.tipo === "ignorada") {
    // So o motivo e o formato, nunca o conteudo: e o que explica por que uma
    // mensagem de grupo "nao apareceu", sem guardar a conversa no log.
    if (!leitura.rotina) {
      console.info("Mensagem de grupo do WhatsApp ignorada", {
        motivo: leitura.motivo,
        formato: formatoDoPayload(corpo),
      });
    }

    return { status: 200, corpo: { resultado: "ignorada", motivo: leitura.motivo } };
  }

  const { mensagem } = leitura;

  // Mesma regra do chatbot: com a instancia configurada, a mensagem de outra
  // instancia nao e nossa.
  if (env.ZAPI_INSTANCE_ID && mensagem.instanceId && mensagem.instanceId !== env.ZAPI_INSTANCE_ID) {
    // O id da instancia nao e segredo (o token e): sem ele no log, "outra
    // instancia" nao diz qual das duas esta errada.
    console.info("Mensagem de grupo do WhatsApp ignorada", {
      motivo: "outra instancia",
      instanciaRecebida: mensagem.instanceId,
    });
    return { status: 200, corpo: { resultado: "ignorada", motivo: "outra instancia" } };
  }

  try {
    const resultado = await coletarMensagemDeGrupo(mensagem);

    if (resultado.resultado === "gravada" && resultado.baixarImagem) {
      const { mensagemId } = resultado;
      after(async () => {
        await baixarImagemDaMensagem(mensagemId);
      });
    }

    return { status: 200, corpo: { resultado: resultado.resultado } };
  } catch (erro) {
    // So o id: o conteudo do grupo nao vai para o log.
    console.error("Falha ao gravar mensagem de grupo do WhatsApp", {
      messageId: mensagem.messageId,
      erro,
    });
    return { status: 500, corpo: { erro: "falha ao gravar" } };
  }
}
