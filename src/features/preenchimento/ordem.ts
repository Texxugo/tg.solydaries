/**
 * A ordem das linhas dentro de uma funcao da grade. Modulo puro: a tela o usa
 * para desenhar a ordem nova na hora, e a action para grava-la — as duas
 * precisam chegar na mesma lista.
 */

/**
 * As linhas na ordem dos ids, com o resto no fim, na ordem em que ja estava.
 *
 * O "resto" e quem entrou na funcao depois que a tela foi desenhada: a lista de
 * ids nao o conhece, e some-lo seria pior que coloca-lo por ultimo. Id sem
 * linha (alguem foi retirado no meio tempo) e ignorado pelo mesmo motivo.
 */
export function aplicarOrdem<Linha extends { id: string }>(
  linhas: readonly Linha[],
  ids: readonly string[],
): Linha[] {
  const porId = new Map(linhas.map((linha) => [linha.id, linha]));
  const ordenadas = [...new Set(ids)].flatMap((id) => porId.get(id) ?? []);
  const vistas = new Set(ordenadas.map((linha) => linha.id));

  return [...ordenadas, ...linhas.filter((linha) => !vistas.has(linha.id))];
}

/** A lista com `id` logo antes de `antesDe`; `null` e o fim. */
export function moverNaOrdem(ids: readonly string[], id: string, antesDe: string | null) {
  if (id === antesDe) {
    return [...ids];
  }

  const demais = ids.filter((atual) => atual !== id);
  const posicao = antesDe === null ? demais.length : demais.indexOf(antesDe);

  return posicao < 0 ? [...ids] : [...demais.slice(0, posicao), id, ...demais.slice(posicao)];
}
