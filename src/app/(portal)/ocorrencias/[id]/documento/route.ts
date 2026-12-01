import type { NextRequest } from "next/server";

import { exigirAcesso } from "@/features/auth/queries";
import { gerarDocumentoDaOcorrencia, nomeDoDocumento } from "@/features/ocorrencias/documento";
import { dadosDoDocumento } from "@/features/ocorrencias/queries";
import { AREA_OCORRENCIAS } from "@/features/ocorrencias/types";

/**
 * O memorando da ocorrencia em Word, gerado na hora a partir do que esta
 * gravado.
 *
 * Route Handler, e nao Server Action: e `GET` de um arquivo, e um
 * `<a href download>` baixa sem JavaScript e com o nome certo — mesmo arranjo
 * da exportacao dos apontamentos. A rota chama `exigirAcesso()` como uma
 * pagina, porque nao passa por layout nenhum.
 */
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/ocorrencias/[id]/documento">,
) {
  await exigirAcesso(AREA_OCORRENCIAS);

  const { id } = await params;
  const dados = await dadosDoDocumento(id);

  if (!dados) {
    return new Response("Ocorrencia nao encontrada nesta competencia.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const conteudo = await gerarDocumentoDaOcorrencia(dados);

  return new Response(conteudo as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${nomeDoDocumento(dados)}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
