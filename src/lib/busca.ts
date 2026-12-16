/**
 * "Sao Joao", "sao joao" e "SAO JOÃO" casam: ninguem digita acento numa busca
 * corrida. Modulo puro, para servir componente client e Server Component.
 */
export function normalizarBusca(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}
