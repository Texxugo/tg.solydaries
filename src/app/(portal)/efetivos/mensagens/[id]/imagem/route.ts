import type { NextRequest } from "next/server";
import { z } from "zod";

import { exigirAcesso } from "@/features/auth/queries";
import { abrirImagemDaMensagem } from "@/features/efetivos/coleta/queries";
import { AREA_EFETIVOS } from "@/features/efetivos/types";

/**
 * A imagem de uma mensagem coletada (o print da planilha), aberta no navegador.
 *
 * Mesmo arranjo da evidencia da ocorrencia: `inline`, com o tipo conferido pelos
 * primeiros bytes no download e `nosniff` para o navegador nao adivinhar outro.
 * A rota nao passa por layout nenhum, entao confere o acesso como uma pagina.
 */
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/efetivos/mensagens/[id]/imagem">,
) {
  await exigirAcesso(AREA_EFETIVOS);

  const id = z.uuid().safeParse((await params).id);
  const imagem = id.success ? await abrirImagemDaMensagem(id.data) : null;

  if (!imagem) {
    return new Response("Imagem nao encontrada.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  return new Response(Buffer.from(imagem.conteudo), {
    headers: {
      "Content-Type": imagem.mime,
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
