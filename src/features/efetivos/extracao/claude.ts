import "server-only";

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";

import { env } from "@/lib/env";

import { SISTEMA_DA_EXTRACAO, type BlocoDaMensagem } from "./prompt";
import { saidaDaExtracaoSchema, type SaidaDaExtracao } from "./saida";

/**
 * A chamada a API do Claude que le as mensagens de um grupo num dia.
 *
 * Saida estruturada (`output_config.format`) com o schema de `saida.ts`: a
 * resposta vem no formato pedido, e o que o schema nao cobre (o numero fora do
 * catalogo) e conferido depois. O formato vai **sem** o parser do SDK — a
 * leitura e feita aqui, depois de conferir o `stop_reason`: uma resposta
 * cortada por `max_tokens` e JSON pela metade, e o parser automatico a
 * transformaria numa excecao sem dizer por que.
 *
 * Streaming porque a resposta de um dia cheio passa de alguns milhares de
 * tokens, e uma requisicao longa sem streaming estoura o tempo do SDK.
 *
 * `fallbacks: "default"`: nos modelos que tem reserva, uma recusa por politica
 * de seguranca (o texto e de portaria e escala, mas um classificador pode
 * errar) e refeita pela propria API no modelo de reserva. O Haiku 5.5, que e o
 * padrao, nao tem reserva: o pedido roda so nele, e a recusa vira erro
 * permanente. O parametro fica porque o modelo e trocavel pelo `.env`.
 *
 * `effort: "medium"` explicito: e o padrao do Haiku 5.5, mas o padrao muda de
 * um modelo para outro, e trocar o modelo nao deveria mudar o esforco junto.
 */

/** O cliente nasce na primeira chamada: sem chave a extracao nem chega aqui. */
let cliente: Anthropic | null = null;

function obterCliente() {
  cliente ??= new Anthropic({
    apiKey: env.ANTHROPIC_API_KEY,
    // O SDK ja refaz 429, 5xx e queda de conexao; um laco proprio seria o dobro.
    maxRetries: 2,
    // Quatro minutos por tentativa. Com as duas repeticoes fica abaixo dos 15
    // minutos em que o job da a extracao como interrompida.
    timeout: 4 * 60 * 1000,
  });

  return cliente;
}

const FORMATO = {
  type: "json_schema" as const,
  schema: betaZodOutputFormat(saidaDaExtracaoSchema).schema,
};

export type UsoDaChamada = {
  entrada: number;
  saida: number;
  cacheLeitura: number;
  cacheEscrita: number;
};

export type ResultadoDoClaude =
  | {
      ok: true;
      saida: SaidaDaExtracao;
      /** O JSON como veio, para guardar em `extracoes_efetivo.resposta`. */
      bruto: unknown;
      modelo: string;
      uso: UsoDaChamada;
    }
  | {
      ok: false;
      erro: string;
      /**
       * `true` quando tentar de novo pode dar certo (limite de uso, API fora,
       * conexao caiu): as mensagens voltam para a fila. `false` e o que repetir
       * nao resolve (chave invalida, recusa, resposta fora do schema).
       */
      transitorio: boolean;
      modelo?: string;
      uso?: UsoDaChamada;
    };

function resumir(mensagem: string) {
  return mensagem.length > 300 ? `${mensagem.slice(0, 297)}...` : mensagem;
}

export async function lerComClaude(pedido: {
  catalogo: string;
  blocos: BlocoDaMensagem[];
}): Promise<ResultadoDoClaude> {
  let resposta: Anthropic.Beta.Messages.BetaMessage;

  try {
    const stream = obterCliente().beta.messages.stream({
      model: env.EFETIVOS_EXTRACAO_MODELO,
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [{ type: "text", text: SISTEMA_DA_EXTRACAO, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content: [
            // O catalogo e igual para todos os grupos da execucao: com o
            // breakpoint nele, so o primeiro grupo paga a leitura inteira.
            { type: "text", text: pedido.catalogo, cache_control: { type: "ephemeral" } },
            ...pedido.blocos,
          ],
        },
      ],
      output_config: { format: FORMATO, effort: "medium" },
    });

    resposta = await stream.finalMessage();
  } catch (erro) {
    if (erro instanceof Anthropic.AuthenticationError) {
      return { ok: false, transitorio: false, erro: "Chave da API do Claude recusada." };
    }

    if (erro instanceof Anthropic.PermissionDeniedError) {
      return { ok: false, transitorio: false, erro: "A chave nao tem acesso a este modelo." };
    }

    if (erro instanceof Anthropic.BadRequestError || erro instanceof Anthropic.NotFoundError) {
      return {
        ok: false,
        transitorio: false,
        erro: resumir(`Pedido recusado pela API do Claude: ${erro.message}`),
      };
    }

    if (erro instanceof Anthropic.RateLimitError) {
      return {
        ok: false,
        transitorio: true,
        erro: "Limite de uso da API do Claude; tenta de novo.",
      };
    }

    if (erro instanceof Anthropic.APIConnectionError) {
      return { ok: false, transitorio: true, erro: "Sem conexao com a API do Claude." };
    }

    if (erro instanceof Anthropic.APIError) {
      const transitorio = (erro.status ?? 500) >= 500;
      return {
        ok: false,
        transitorio,
        erro: resumir(`API do Claude respondeu ${erro.status ?? "?"}: ${erro.message}`),
      };
    }

    return {
      ok: false,
      transitorio: true,
      erro: resumir(`Falha na chamada ao Claude: ${erro instanceof Error ? erro.message : erro}`),
    };
  }

  const uso: UsoDaChamada = {
    entrada: resposta.usage.input_tokens,
    saida: resposta.usage.output_tokens,
    cacheLeitura: resposta.usage.cache_read_input_tokens ?? 0,
    cacheEscrita: resposta.usage.cache_creation_input_tokens ?? 0,
  };
  const modelo = resposta.model;

  if (resposta.stop_reason === "refusal") {
    const categoria = resposta.stop_details?.category;
    return {
      ok: false,
      transitorio: false,
      erro: `O Claude recusou ler estas mensagens${categoria ? ` (${categoria})` : ""}.`,
      modelo,
      uso,
    };
  }

  if (resposta.stop_reason === "max_tokens") {
    return {
      ok: false,
      transitorio: false,
      erro: "A resposta passou do tamanho maximo e veio cortada.",
      modelo,
      uso,
    };
  }

  const texto = resposta.content
    .flatMap((bloco) => (bloco.type === "text" ? [bloco.text] : []))
    .join("");

  let bruto: unknown;

  try {
    bruto = JSON.parse(texto);
  } catch {
    return { ok: false, transitorio: false, erro: "A resposta nao veio em JSON.", modelo, uso };
  }

  const saida = saidaDaExtracaoSchema.safeParse(bruto);

  if (!saida.success) {
    return {
      ok: false,
      transitorio: false,
      erro: resumir(`A resposta fugiu do formato: ${saida.error.issues[0]?.message ?? ""}`),
      modelo,
      uso,
    };
  }

  return { ok: true, saida: saida.data, bruto, modelo, uso };
}
