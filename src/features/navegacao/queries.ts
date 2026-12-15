import "server-only";

import { podeAcessar, type SujeitoDoAcesso } from "@/features/acessos/areas";
import { contarAConfirmar } from "@/features/efetivos/revisao/queries";
import { contarSinalizadosPendentes } from "@/features/sinalizacoes/queries";

import type { ContadorDoMenu } from "./itens";

/**
 * Os numeros ao lado dos itens do menu. Sao desenhados em **toda** tela, entao
 * so entram contagens baratas — uma consulta cada. As pendencias do ponto
 * ficam de fora de proposito: contar exige refazer a apuracao da competencia
 * inteira, e isso pesaria em cada clique do portal.
 *
 * Cada contagem so roda para quem tem a area: o menu nem mostra o item a quem
 * nao tem, e a leitura nao deveria acontecer por ele.
 */
export async function contadoresDoMenu(
  usuario: SujeitoDoAcesso,
): Promise<Partial<Record<ContadorDoMenu, number>>> {
  const [revisao, sinalizados] = await Promise.all([
    podeAcessar(usuario, "efetivos") ? contarAConfirmar() : Promise.resolve(undefined),
    podeAcessar(usuario, "sinalizacoes")
      ? contarSinalizadosPendentes()
      : Promise.resolve(undefined),
  ]);

  return { revisao, sinalizados };
}
