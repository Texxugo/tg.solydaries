import { rotuloDoAfastamento } from "./afastamentos";
import { seloDaSituacao } from "./situacoes";
import type { FuncionarioResumo } from "./types";

/**
 * O selo ao lado do nome, na lista e na barra da ficha: so quando a pessoa foge
 * do normal. Inativo vence tudo; depois o afastamento lancado no portal que
 * cobre hoje (e a informacao mais nova); por ultimo a situacao da folha.
 *
 * Modulo puro: lido pela lista (client) e pela ficha (servidor).
 */
export function seloDoFuncionario(
  funcionario: Pick<FuncionarioResumo, "ativo" | "afastamentoHoje" | "situacao">,
): string | null {
  if (!funcionario.ativo) {
    return "Inativo";
  }

  if (funcionario.afastamentoHoje) {
    return rotuloDoAfastamento(funcionario.afastamentoHoje);
  }

  return seloDaSituacao(funcionario.situacao);
}
