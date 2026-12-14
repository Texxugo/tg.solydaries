/**
 * Roda os casos de `docs/efetivos/casos_teste_efetivos.json` contra o Claude,
 * com o mesmo prompt, o mesmo catalogo e a mesma chamada do job de extracao, e
 * compara o que voltou com o esperado.
 *
 *   npm run efetivos:casos                     # todos os casos
 *   npm run efetivos:casos -- --caso=3         # so o terceiro
 *   npm run efetivos:casos -- --sem-catalogo   # catalogo vazio (so o texto)
 *   npm run efetivos:casos -- --saida=r.json   # grava as respostas e as diferencas
 *
 * **Cada caso e uma chamada paga a API** (com o modelo de
 * `EFETIVOS_EXTRACAO_MODELO`). Precisa de `ANTHROPIC_API_KEY` e do banco no
 * `.env`: o catalogo e o do portal, como no job. Nada e gravado no banco.
 *
 * O caso e uma mensagem so; o que traz `mensagens` (uma lista de textos) vira
 * uma mensagem por item — e o caso das duas mensagens do mesmo dia.
 *
 * A comparacao e por texto, porque o esperado nao tem ids: posto, data,
 * periodo, cidade, cada pessoa (casada pelo nome) com local, horario, escala e
 * excecao, e a lideranca. Os alertas sao escritos pelo modelo com as palavras
 * dele: o script compara a quantidade e mostra os dois lados.
 *
 * Roda no Node puro, como o seed: `scripts/casos-efetivos/resolver.mjs` resolve
 * o alias `@/` e os imports sem extensao, e `--conditions=react-server` deixa o
 * `server-only` passar.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

process.loadEnvFile?.(".env");

// Depois do .env: `src/lib/env.ts` le as variaveis na importacao.
const { montarCatalogo } = await import("@/features/efetivos/extracao/catalogo");
const { lerComClaude } = await import("@/features/efetivos/extracao/claude");
const { blocosDasMensagens, textoDoCatalogo } = await import("@/features/efetivos/extracao/prompt");
const { interpretarHora } = await import("@/features/efetivos/horario");
const { normalizarTexto } = await import("@/features/efetivos/revisao/sugestoes");
const { env } = await import("@/lib/env");

type Esperado = {
  posto_texto: string | null;
  cidade: string | null;
  data: string;
  data_inferida: boolean;
  periodo: string | null;
  registros: {
    local_texto: string | null;
    vaga?: string | null;
    funcionario_texto: string;
    entrada: string | null;
    saida: string | null;
    escala: string | null;
    excecao: { tipo: string; cobrindo?: string | null } | null;
  }[];
  lideranca: { papel: string; nome: string }[];
  alertas: string[];
};

type Caso = {
  nome: string;
  entrada: string;
  mensagens?: string[];
  esperado: { relatorios: Esperado[] };
};

const { values: opcoes } = parseArgs({
  options: {
    casos: { type: "string", default: "docs/efetivos/casos_teste_efetivos.json" },
    caso: { type: "string" },
    "sem-catalogo": { type: "boolean", default: false },
    saida: { type: "string" },
  },
});

if (!env.ANTHROPIC_API_KEY) {
  console.error("ANTHROPIC_API_KEY nao esta no .env: nao ha como chamar o Claude.");
  process.exit(1);
}

const arquivo = JSON.parse(readFileSync(opcoes.casos, "utf8")) as {
  _descricao?: string;
  casos: Caso[];
};

// "data_recebimento assumida: 2026-12-10" — o dia em que as mensagens chegaram.
const DIA = arquivo._descricao?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? "2026-12-10";

const escolhidos = arquivo.casos
  .map((caso, indice) => ({ caso, numero: indice + 1 }))
  .filter(({ numero }) => !opcoes.caso || numero === Number(opcoes.caso));

if (escolhidos.length === 0) {
  console.error(`Caso ${opcoes.caso} nao existe (ha ${arquivo.casos.length}).`);
  process.exit(1);
}

const catalogo = opcoes["sem-catalogo"]
  ? { postos: [], locais: [], tipos: [], pessoas: [] }
  : await montarCatalogo();
const textoCatalogo = textoDoCatalogo(catalogo);

console.log(
  `Modelo ${env.EFETIVOS_EXTRACAO_MODELO} · ${escolhidos.length} caso(s) · catalogo com ` +
    `${catalogo.postos.length} postos, ${catalogo.locais.length} locais, ` +
    `${catalogo.pessoas.length} pessoas e ${catalogo.tipos.length} tipos\n`,
);

// --- comparacao -------------------------------------------------------------

/** Igual sem acento, caixa e pontuacao; "Portaria De Servico" = "PORTARIA DE SERVIÇO". */
function mesmoTexto(a: string | null | undefined, b: string | null | undefined) {
  return normalizarTexto(a ?? "") === normalizarTexto(b ?? "");
}

/** O posto pode vir com ou sem "Condominio"/"Residencial" na frente. */
function mesmoPosto(a: string | null, b: string | null) {
  const limpar = (texto: string | null) =>
    normalizarTexto(texto ?? "").replace(/^(condominio|residencial|transportadora) /, "");
  return limpar(a) === limpar(b);
}

/**
 * A mesma pessoa: o nome igual, ou um contido no outro com o mesmo primeiro
 * nome e pelo menos duas palavras ("Gustavo Venzer Zacharias" e o "Gustavo
 * Venzer Zacharias Paixao" do cadastro). O modelo pode devolver o nome inteiro
 * da pessoa que casou, e isso nao e erro de leitura.
 */
function mesmaPessoa(a: string | null | undefined, b: string | null | undefined) {
  const palavras = (texto: string | null | undefined) =>
    normalizarTexto(texto ?? "")
      .split(" ")
      .filter(Boolean);
  const [curto, longo] = [palavras(a), palavras(b)].sort((x, y) => x.length - y.length);

  if (curto.join(" ") === longo.join(" ")) return true;
  if (curto.length < 2 || curto[0] !== longo[0]) return false;
  return curto.every((palavra) => longo.includes(palavra));
}

/** O local sem o numero da vaga no fim: "PORTARIA SOCIAL 01" = "Portaria Social". */
function mesmoLocal(a: string | null | undefined, b: string | null | undefined) {
  const limpar = (texto: string | null | undefined) =>
    normalizarTexto(texto ?? "").replace(/ \d+$/, "");
  return limpar(a) === limpar(b);
}

/** "01" = "1": a vaga e um numero escrito de varios jeitos. */
function mesmaVaga(a: string | null | undefined, b: string | null | undefined) {
  const limpar = (texto: string | null | undefined) =>
    (texto ?? "").trim().replace(/^0+(?=\d)/, "");
  return limpar(a) === limpar(b);
}

/**
 * Os alertas que dependem do cadastro em que o script roda, e nao da mensagem:
 * os casos usam nomes e locais de exemplo, que o cadastro de producao nao tem.
 * Saem da contagem dos dois lados.
 */
const ALERTA_DO_CADASTRO =
  /sem correspondencia|nao identificad|fora do cadastro|nao esta em locais|casa tambem|cadastrad[oa] no posto|possivel freelancer/;

function alertasDaMensagem(alertas: string[]) {
  return alertas.filter((alerta) => !ALERTA_DO_CADASTRO.test(normalizarTexto(alerta)));
}

function mesmaHora(a: string | null, b: string | null) {
  return (a ? interpretarHora(a) : null) === (b ? interpretarHora(b) : null);
}

type Resultado = { conferidos: number; certos: number; diferencas: string[] };

function conferir(
  resultado: Resultado,
  campo: string,
  ok: boolean,
  esperado: unknown,
  veio: unknown,
) {
  resultado.conferidos += 1;

  if (ok) {
    resultado.certos += 1;
  } else {
    resultado.diferencas.push(
      `${campo}: esperado ${JSON.stringify(esperado)}, veio ${JSON.stringify(veio)}`,
    );
  }
}

type Relatorio =
  Awaited<ReturnType<typeof lerComClaude>> extends infer R
    ? R extends { ok: true; saida: { relatorios: (infer T)[] } }
      ? T
      : never
    : never;

function compararRelatorio(
  esperado: Esperado,
  veio: Relatorio,
  prefixo: string,
  resultado: Resultado,
) {
  conferir(
    resultado,
    `${prefixo} posto`,
    mesmoPosto(esperado.posto_texto, veio.posto_texto),
    esperado.posto_texto,
    veio.posto_texto,
  );
  conferir(
    resultado,
    `${prefixo} cidade`,
    mesmoTexto(esperado.cidade, veio.cidade),
    esperado.cidade,
    veio.cidade,
  );
  conferir(resultado, `${prefixo} data`, esperado.data === veio.data, esperado.data, veio.data);
  conferir(
    resultado,
    `${prefixo} data inferida`,
    esperado.data_inferida === veio.data_inferida,
    esperado.data_inferida,
    veio.data_inferida,
  );
  conferir(
    resultado,
    `${prefixo} periodo`,
    esperado.periodo === veio.periodo,
    esperado.periodo,
    veio.periodo,
  );

  const sobrando = [...veio.registros];

  for (const registro of esperado.registros) {
    const nome = registro.funcionario_texto;
    const indice = sobrando.findIndex((outro) => mesmaPessoa(outro.funcionario_texto, nome));

    if (indice < 0) {
      conferir(resultado, `${prefixo} pessoa`, false, nome, "(ausente)");
      continue;
    }

    const [achado] = sobrando.splice(indice, 1);
    const onde = `${prefixo} ${nome}`;

    conferir(resultado, `${onde}: pessoa`, true, nome, achado.funcionario_texto);
    conferir(
      resultado,
      `${onde}: local`,
      mesmoLocal(registro.local_texto, achado.local_texto),
      registro.local_texto,
      achado.local_texto,
    );

    if ("vaga" in registro) {
      conferir(
        resultado,
        `${onde}: vaga`,
        mesmaVaga(registro.vaga, achado.vaga),
        registro.vaga ?? null,
        achado.vaga ?? null,
      );
    }
    conferir(
      resultado,
      `${onde}: entrada`,
      mesmaHora(registro.entrada, achado.entrada),
      registro.entrada,
      achado.entrada,
    );
    conferir(
      resultado,
      `${onde}: saida`,
      mesmaHora(registro.saida, achado.saida),
      registro.saida,
      achado.saida,
    );
    conferir(
      resultado,
      `${onde}: escala`,
      mesmoTexto(registro.escala, achado.escala),
      registro.escala,
      achado.escala,
    );
    conferir(
      resultado,
      `${onde}: excecao`,
      (registro.excecao?.tipo ?? null) === (achado.excecao?.tipo ?? null),
      registro.excecao?.tipo ?? null,
      achado.excecao?.tipo ?? null,
    );

    if (registro.excecao && "cobrindo" in registro.excecao) {
      conferir(
        resultado,
        `${onde}: cobrindo`,
        mesmoTexto(registro.excecao.cobrindo, achado.excecao?.cobrindo),
        registro.excecao.cobrindo ?? null,
        achado.excecao?.cobrindo ?? null,
      );
    }
  }

  for (const extra of sobrando) {
    conferir(resultado, `${prefixo} pessoa a mais`, false, null, extra.funcionario_texto);
  }

  const lideres = (lista: { papel: string; nome: string }[]) =>
    lista
      .map((lider) => `${lider.papel}:${normalizarTexto(lider.nome)}`)
      .sort()
      .join(", ");

  conferir(
    resultado,
    `${prefixo} lideranca`,
    lideres(esperado.lideranca) === lideres(veio.lideranca),
    esperado.lideranca,
    veio.lideranca,
  );

  // Os alertas tem a redacao do modelo: so a quantidade e conferida, e sem os
  // que dependem do cadastro.
  const alertasEsperados = alertasDaMensagem(esperado.alertas);
  const alertasVindos = alertasDaMensagem(veio.alertas);
  conferir(
    resultado,
    `${prefixo} alertas`,
    alertasEsperados.length === alertasVindos.length,
    alertasEsperados,
    alertasVindos,
  );
}

// --- execucao ---------------------------------------------------------------

const relatorioFinal: unknown[] = [];
let totalConferidos = 0;
let totalCertos = 0;
let custoEntrada = 0;
let custoSaida = 0;

for (const { caso, numero } of escolhidos) {
  const textos = caso.mensagens ?? [caso.entrada];
  const blocos = blocosDasMensagens(
    { dia: DIA, nome: "Casos de teste", posto: null, observacoes: null },
    textos.map((texto, indice) => ({
      hora: `07:${String(indice).padStart(2, "0")}`,
      remetente: "Lider",
      texto,
      editada: false,
      imagem: null,
      avisoDaImagem: null,
    })),
  );

  const inicio = Date.now();
  const resposta = await lerComClaude({ catalogo: textoCatalogo, blocos });
  const segundos = ((Date.now() - inicio) / 1000).toFixed(1);

  console.log(`#${numero} ${caso.nome} (${segundos}s)`);

  if (!resposta.ok) {
    console.log(`   ERRO: ${resposta.erro}\n`);
    relatorioFinal.push({ caso: numero, nome: caso.nome, erro: resposta.erro });
    continue;
  }

  custoEntrada += resposta.uso.entrada + resposta.uso.cacheLeitura + resposta.uso.cacheEscrita;
  custoSaida += resposta.uso.saida;

  const resultado: Resultado = { conferidos: 0, certos: 0, diferencas: [] };
  const esperados = caso.esperado.relatorios;
  const veio = resposta.saida.relatorios;

  conferir(
    resultado,
    "relatorios",
    esperados.length === veio.length,
    esperados.length,
    veio.length,
  );

  esperados.forEach((esperado, indice) => {
    if (veio[indice]) {
      compararRelatorio(
        esperado,
        veio[indice],
        esperados.length > 1 ? `[relatorio ${indice + 1}]` : "",
        resultado,
      );
    }
  });

  totalConferidos += resultado.conferidos;
  totalCertos += resultado.certos;

  console.log(`   ${resultado.certos}/${resultado.conferidos} conferidos certos`);

  for (const diferenca of resultado.diferencas) {
    console.log(`   - ${diferenca.trim()}`);
  }

  console.log();
  relatorioFinal.push({
    caso: numero,
    nome: caso.nome,
    certos: resultado.certos,
    conferidos: resultado.conferidos,
    diferencas: resultado.diferencas,
    resposta: resposta.saida,
    uso: resposta.uso,
    modelo: resposta.modelo,
  });
}

const percentual = totalConferidos ? Math.round((totalCertos / totalConferidos) * 100) : 0;

console.log(
  `Total: ${totalCertos}/${totalConferidos} (${percentual}%) · tokens: ${custoEntrada} de entrada, ${custoSaida} de saida`,
);

if (opcoes.saida) {
  writeFileSync(opcoes.saida, JSON.stringify(relatorioFinal, null, 2));
  console.log(`Respostas e diferencas em ${opcoes.saida}`);
}

// O pool do banco aberto pelo catalogo seguraria o processo vivo.
process.exit(0);
