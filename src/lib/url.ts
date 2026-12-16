/**
 * Monta o endereco de uma lista mudando alguns parametros e mantendo os
 * outros. `null` (ou "") tira o parametro. Modulo puro: serve o Server
 * Component que desenha os links e o client que navega.
 */
export type ParametrosDaLista = Record<string, string | string[] | undefined>;

export function hrefDaLista(
  base: string,
  atuais: ParametrosDaLista | URLSearchParams,
  mudancas: Record<string, string | number | null | undefined>,
) {
  const parametros = new URLSearchParams();

  const entradas =
    atuais instanceof URLSearchParams ? [...atuais.entries()] : Object.entries(atuais);

  for (const [chave, valor] of entradas) {
    if (typeof valor === "string" && valor !== "") {
      parametros.set(chave, valor);
    }
  }

  for (const [chave, valor] of Object.entries(mudancas)) {
    if (valor === null || valor === undefined || valor === "") {
      parametros.delete(chave);
    } else {
      parametros.set(chave, String(valor));
    }
  }

  const texto = parametros.toString();

  return texto ? `${base}?${texto}` : base;
}
