import type { NextRequest } from "next/server";

import { exigirAcesso } from "@/features/auth/queries";
import { abrirEvidencia } from "@/features/ocorrencias/queries";
import { AREA_OCORRENCIAS } from "@/features/ocorrencias/types";

/**
 * Uma evidencia de ocorrencia (o print), aberta no navegador.
 *
 * Mesmo arranjo do documento da movimentacao: `inline`, com o tipo conferido
 * pelos primeiros bytes no envio (so JPEG e PNG) e `nosniff` para o navegador
 * nao adivinhar outro. Fora da competencia em vigor a evidencia nao abre, como
 * a ocorrencia nao aparece na lista.
 */
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/ocorrencias/evidencias/[id]">,
) {
  await exigirAcesso(AREA_OCORRENCIAS);

  const { id } = await params;
  const evidencia = await abrirEvidencia(id);

  if (!evidencia) {
    return new Response("Evidencia nao encontrada nesta competencia.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  // `filename` em ASCII para navegador antigo; `filename*` com o nome inteiro,
  // acentos inclusive (RFC 6266).
  const ascii = evidencia.nome.normalize("NFD").replace(/[^\x20-\x7e]/g, "");

  return new Response(Buffer.from(evidencia.conteudo), {
    headers: {
      "Content-Type": evidencia.tipoMime,
      "Content-Disposition": `inline; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(evidencia.nome)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
