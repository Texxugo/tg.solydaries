import type { NextRequest } from "next/server";

import { exigirAcesso } from "@/features/auth/queries";
import {
  gerarPlanilhaDosLancamentos,
  nomeDaPlanilhaDosLancamentos,
} from "@/features/efetivos/exportacao";
import { listarLancamentos, listarPostosDoLancamento } from "@/features/efetivos/queries";
import { exportacaoEfetivosSchema } from "@/features/efetivos/schema";
import { AREA_EFETIVOS } from "@/features/efetivos/types";

/**
 * A planilha dos lancamentos de um periodo (`?de=&ate=&posto=`), de um posto ou
 * de todos.
 *
 * Route Handler, e nao Server Action, pelo mesmo motivo das outras
 * exportacoes: download e `GET` de um arquivo, e o formulario o faz sem
 * JavaScript. A checagem de acesso e a de uma pagina — nenhuma rota passa pelo
 * layout.
 */
export async function GET(request: NextRequest) {
  const usuario = await exigirAcesso(AREA_EFETIVOS);

  const recorte = exportacaoEfetivosSchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );

  if (!recorte.success) {
    return new Response(recorte.error.issues[0]?.message ?? "Periodo invalido.", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const { de, ate, postoId } = recorte.data;

  // Posto que nao esta na lista do lancamento (desativado, inexistente) e
  // "todos": o mesmo criterio da tela.
  const postos = await listarPostosDoLancamento();
  const posto = postos.find((item) => item.id === postoId) ?? null;

  const conteudo = await gerarPlanilhaDosLancamentos({
    geradoPor: usuario.nome,
    de,
    ate,
    lancamentos: await listarLancamentos({ de, ate, postoId: posto?.id ?? null }),
  });

  return new Response(conteudo as Uint8Array<ArrayBuffer>, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nomeDaPlanilhaDosLancamentos(de, ate, posto?.codigo)}"`,
      // Dado de pessoal: nem o navegador nem proxy nenhum guarda uma copia.
      "Cache-Control": "private, no-store",
    },
  });
}
