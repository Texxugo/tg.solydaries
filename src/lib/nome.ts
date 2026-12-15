/**
 * Como nomes de pessoa, empresa e cargo aparecem na tela.
 *
 * A folha manda tudo em maiusculas ("CARLA REGINA MENDES"), e e assim que o
 * banco guarda — a importacao compara com o que veio, e as exportacoes (Word,
 * Excel) seguem o que a folha espera. So a exibicao muda: iniciais maiusculas,
 * preposicoes minusculas e siglas de razao social como estao.
 *
 * Modulo puro: e usado por Server Components e por componentes client.
 */

/** Ligam partes do nome e ficam minusculas, salvo no comeco. */
const PREPOSICOES = new Set(["de", "da", "das", "do", "dos", "e", "di", "du", "del"]);

/** Siglas que continuam em maiusculas (razao social, numerais romanos). */
const SIGLAS = new Set([
  "ltda",
  "me",
  "epp",
  "eireli",
  "s/a",
  "s.a.",
  "sa",
  "cnpj",
  "ii",
  "iii",
  "iv",
  "vi",
  "vii",
  "viii",
  "ix",
  "xi",
  "cco",
  "rh",
]);

function capitalizar(palavra: string) {
  // Hifen e apostrofo separam partes que tambem comecam em maiuscula
  // ("Ana-Maria", "D'Avila").
  return palavra.replace(/(^|[-'’])(\p{L})/gu, (_, separador: string, letra: string) => {
    return separador + letra.toLocaleUpperCase("pt-BR");
  });
}

/**
 * "CARLA REGINA DE SOUZA" -> "Carla Regina de Souza";
 * "PREVSERV PORTARIA E LIMPEZA LTDA" -> "Prevserv Portaria e Limpeza LTDA".
 *
 * Texto que ja chega com minusculas (digitado no portal) tambem passa pela
 * regra: a tela fica igual para quem veio da folha e para quem nao veio.
 */
export function nomeParaExibir(nome: string | null | undefined): string {
  if (!nome) {
    return "";
  }

  return nome
    .trim()
    .split(/\s+/)
    .map((original, posicao) => {
      const palavra = original.toLocaleLowerCase("pt-BR");

      // Sem vogal nenhuma nao e palavra, e sigla ("LC", "GP01", "TV").
      if (SIGLAS.has(palavra) || !/[aeiouyáéíóúâêôãõàü]/.test(palavra)) {
        return palavra.toLocaleUpperCase("pt-BR");
      }

      if (posicao > 0 && PREPOSICOES.has(palavra)) {
        return palavra;
      }

      return capitalizar(palavra);
    })
    .join(" ");
}
