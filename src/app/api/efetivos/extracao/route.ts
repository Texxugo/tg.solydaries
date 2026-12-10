import type { NextRequest } from "next/server";

import { extracaoLigada, extrairDiasProntos } from "@/features/efetivos/extracao/extrair";
import { env } from "@/lib/env";
import { segredoConfere } from "@/lib/segredo";

/**
 * O job da extracao do efetivo (fase 2), chamado por um cron do servidor:
 *
 *   curl -fsS -X POST -H "Authorization: Bearer $SEGREDO" https://<portal>/api/efetivos/extracao
 *
 * Fica em `/api`, fora do `proxy.ts`, e por isso confere o proprio segredo
 * (`EFETIVOS_EXTRACAO_SECRET`). Sem ele a rota fica desligada: um endpoint que
 * gasta a API do Claude nao pode nascer aberto. O segredo vale no header
 * `Authorization: Bearer` ou em `?token=`, comparado em tempo constante.
 *
 * Responde quando termina (alguns lotes, um de cada vez), com o resumo do que
 * fez — e o que o cron grava no log.
 */

function resposta(status: number, corpo: object) {
  return Response.json(corpo, { status, headers: { "Cache-Control": "no-store" } });
}

function tokenDoPedido(request: NextRequest) {
  const cabecalho = request.headers.get("authorization");
  const bearer = cabecalho?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();

  return bearer || request.nextUrl.searchParams.get("token");
}

export async function POST(request: NextRequest) {
  const segredo = env.EFETIVOS_EXTRACAO_SECRET;

  if (!segredo) {
    return resposta(503, { erro: "job desligado" });
  }

  if (!segredoConfere(tokenDoPedido(request), segredo)) {
    return resposta(401, { erro: "token invalido" });
  }

  if (!extracaoLigada()) {
    return resposta(503, { erro: "extracao desligada: falta ANTHROPIC_API_KEY" });
  }

  try {
    return resposta(200, await extrairDiasProntos());
  } catch (erro) {
    console.error("[efetivos/extracao] falha no job", erro);
    return resposta(500, { erro: "falha no job" });
  }
}
