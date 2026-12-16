import type { EfetivoComportamento, EfetivoExtraidoExcecao } from "@/db/schema";

/**
 * O que a revisao sugere quando o Claude nao casou um texto com o cadastro.
 *
 * Modulo puro. As sugestoes so preenchem o formulario — quem confirma ve o
 * texto da mensagem ao lado e decide. Por isso o criterio e **conservador**:
 * so sugere quando um candidato, e so um, casa. Dois "Joao" e nenhuma
 * sugestao; um palpite errado preenchido parece certo e passa pela revisao.
 */

/** Palavras que nao identificam ninguem: ficam fora da comparacao de nomes. */
const LIGACOES = new Set(["de", "da", "do", "das", "dos", "e"]);

/** Sem acento, minusculo, so letras, digitos e um espaco entre as palavras. */
export function normalizarTexto(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function palavras(nome: string) {
  return normalizarTexto(nome)
    .split(" ")
    .filter((palavra) => palavra.length > 1 && !LIGACOES.has(palavra));
}

/**
 * O unico candidato cujo nome contem todas as palavras do texto, comecando
 * pela mesma: "Gabriela Dias" casa com "GABRIELA DIAS DE SOUZA", mas nao com
 * "MARIA GABRIELA DIAS". Texto de uma palavra so ("Gabriela") nao sugere nada —
 * primeiro nome sozinho e palpite.
 */
export function casarPorNome<T extends { nome: string }>(texto: string | null, candidatos: T[]) {
  const encontrados = candidatosPorNome(texto, candidatos);

  return encontrados.length === 1 ? encontrados[0] : null;
}

/**
 * Todos os candidatos que o criterio de `casarPorNome()` aceita. Com mais de
 * um, a tela diz quantos sao ("2 possiveis") em vez de escolher.
 */
export function candidatosPorNome<T extends { nome: string }>(
  texto: string | null,
  candidatos: T[],
) {
  const procuradas = palavras(texto ?? "");

  if (procuradas.length < 2) {
    return [];
  }

  return candidatos.filter((candidato) => {
    const dele = palavras(candidato.nome);

    return dele[0] === procuradas[0] && procuradas.every((palavra) => dele.includes(palavra));
  });
}

/**
 * O local cujo nome e o texto, sem acento nem caixa e sem o numero da vaga no
 * fim ("PORTARIA SOCIAL 01" -> Portaria Social).
 */
export function casarLocal<T extends { nome: string }>(texto: string | null, locais: T[]) {
  const procurado = normalizarTexto(texto ?? "").replace(/( \d+)+$/, "");

  if (!procurado) {
    return null;
  }

  const encontrados = locais.filter((local) => normalizarTexto(local.nome) === procurado);

  return encontrados.length === 1 ? encontrados[0] : null;
}

/** Palavras que o lider poe antes do nome do posto e que o cadastro nao tem. */
const PREFIXOS_DE_POSTO = /^(condominio|residencial|edificio|cond|res|ed) /;

/**
 * O posto pelo codigo ou pelo nome, sem acento, caixa nem "Condominio" na
 * frente. Igualdade, e nao "contem": "Portal" casaria com tres postos.
 */
export function casarPosto<T extends { codigo: string; nome: string }>(
  texto: string | null,
  postos: T[],
) {
  const procurado = normalizarTexto(texto ?? "").replace(PREFIXOS_DE_POSTO, "");

  if (!procurado) {
    return null;
  }

  const encontrados = postos.filter(
    (posto) =>
      normalizarTexto(posto.codigo) === procurado ||
      normalizarTexto(posto.nome).replace(PREFIXOS_DE_POSTO, "") === procurado,
  );

  return encontrados.length === 1 ? encontrados[0] : null;
}

/** Que comportamento de tipo cada excecao lida pelo Claude pede. */
const COMPORTAMENTO_DA_EXCECAO: Record<EfetivoExtraidoExcecao, EfetivoComportamento> = {
  cobertura: "cobertura",
  troca: "troca",
  sem_cobertura: "falta_sem_cobertura",
  ft: "simples",
};

/** Como a operacao escreve "folga trabalhada" no rotulo do tipo. */
const ROTULO_DE_FOLGA_TRABALHADA = /^(ft|folga trabalhada|extra|se)$/;

/**
 * O tipo de excecao do portal para a excecao que o Claude leu, quando ele nao
 * casou nenhum: o unico tipo ativo com aquele comportamento. A folga
 * trabalhada e `simples`, que e o comportamento de muitos tipos (atestado,
 * dobra...), entao ali vale o rotulo.
 */
export function sugerirTipo<T extends { comportamento: EfetivoComportamento; rotulo: string }>(
  excecao: EfetivoExtraidoExcecao,
  tipos: T[],
) {
  const comportamento = COMPORTAMENTO_DA_EXCECAO[excecao];
  const candidatos = tipos.filter((tipo) =>
    excecao === "ft"
      ? ROTULO_DE_FOLGA_TRABALHADA.test(normalizarTexto(tipo.rotulo))
      : tipo.comportamento === comportamento,
  );

  return candidatos.length === 1 ? candidatos[0] : null;
}
