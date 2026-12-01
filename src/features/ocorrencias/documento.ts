import "server-only";

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeightRule,
  ImageRun,
  LineRuleType,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TabStopType,
  TextRun,
  VerticalAlignTable,
  WidthType,
} from "docx";

import { formatarData } from "@/features/competencias/periodo";
import { formatarInstante } from "@/features/apontamentos/components/formatar-instante";

import type { TipoDaEvidencia } from "./evidencias-regras";

/**
 * O memorando da ocorrencia, em Word (`.docx`).
 *
 * Segue o modelo de parecer da operacao: a faixa verde no canto da pagina com
 * o ano, a linha vertical que desce dela e, a direita da linha, o assunto e o
 * contrato. Sem a cidade e sem o "Parecer Operacional" do modelo — o documento
 * e de uma ocorrencia, e nao um parecer. Depois do cabecalho vem o ocorrido em
 * texto corrido e as evidencias, uma imagem por bloco, com a legenda embaixo.
 *
 * **O documento nao e guardado**: ele e gerado a cada download a partir do que
 * a ocorrencia tem gravado. Corrigir a descricao ou tirar um print muda o
 * proximo arquivo sem nenhuma versao velha do memorando para tras — a mesma
 * razao pela qual a apuracao do ponto nao tem coluna de falta.
 *
 * Medidas em DXA (vinte avos de ponto; 567 = 1 cm), como no relatorio dos
 * apontamentos: o LibreOffice ignora largura percentual de tabela.
 */

/** A4. */
const LARGURA_DA_PAGINA = 11906;

/**
 * Onde corre a linha vertical, medido da borda da pagina. No modelo ela fica a
 * pouco mais de 2 cm, e a faixa verde comeca na borda, a esquerda dela.
 */
const LINHA = 1304;

/** O respiro entre a linha e o texto — e onde o corpo do documento comeca. */
const RECUO = 255;

const MARGEM_ESQUERDA = LINHA + RECUO;
const MARGEM_DIREITA = 1134;
const MARGEM_INFERIOR = 1134;

/** A largura do texto: da margem esquerda a direita. */
const LARGURA_UTIL = LARGURA_DA_PAGINA - MARGEM_ESQUERDA - MARGEM_DIREITA;

/** A faixa verde: da borda da pagina ate ~6,2 cm, com ~2,5 cm de altura. */
const LARGURA_DO_ANO = 2210;
const ALTURA_DA_FAIXA = 1418;

/**
 * Onde o valor comeca, a partir do rotulo. Rotulo e valor vao na mesma linha,
 * separados por tabulacao — e e a tabulacao que alinha os valores entre si.
 */
const COLUNA_DO_VALOR = 1600;

/** As cores do modelo: o verde da faixa e o verde-oliva dos rotulos. */
const VERDE = "00B050";
const VERDE_ROTULO = "77933C";
const PRETO = "000000";
const CINZA = "595959";
const BRANCO = "FFFFFF";

const FONTE = "Arial";
const FONTE_DO_ROTULO = "Calibri";
const FONTE_DO_ANO = "Cambria";

const ESTILO_DO_RODAPE = "RodapeDaOcorrencia";

/**
 * O maior tamanho de uma evidencia, em pixels (96 por polegada, a unidade do
 * `ImageRun`). A largura e a do texto; a altura deixa a legenda caber na mesma
 * pagina que a imagem.
 */
const LARGURA_MAXIMA_DA_IMAGEM = Math.floor(LARGURA_UTIL / 15);
const ALTURA_MAXIMA_DA_IMAGEM = 560;

const SEM_BORDA = { style: BorderStyle.NONE, size: 0, color: "auto" };
const SEM_BORDAS = { top: SEM_BORDA, bottom: SEM_BORDA, left: SEM_BORDA, right: SEM_BORDA };

export type EvidenciaDoDocumento = {
  nome: string;
  tipoMime: TipoDaEvidencia;
  largura: number;
  altura: number;
  conteudo: Uint8Array;
};

export type DadosDoDocumento = {
  assunto: string;
  posto: { codigo: string; nome: string };
  /** `YYYY-MM-DD`. */
  data: string;
  descricao: string;
  registradoPor: string | null;
  registradoEm: Date;
  evidencias: EvidenciaDoDocumento[];
};

function trecho(
  texto: string,
  opcoes: {
    fonte?: string;
    tamanho?: number;
    cor?: string;
    negrito?: boolean;
    italico?: boolean;
  } = {},
) {
  return new TextRun({
    text: texto,
    font: opcoes.fonte ?? FONTE,
    size: opcoes.tamanho ?? 22,
    color: opcoes.cor ?? PRETO,
    bold: opcoes.negrito ?? false,
    italics: opcoes.italico ?? false,
  });
}

/**
 * Uma linha do cabecalho: rotulo em italico e valor na tabulacao. O assunto
 * leva o rotulo preto e maior, como no modelo; os demais, o verde-oliva menor.
 */
function linhaDoCabecalho(rotulo: string, valor: string, principal = false) {
  return new Paragraph({
    tabStops: [{ type: TabStopType.LEFT, position: COLUNA_DO_VALOR }],
    spacing: { after: principal ? 60 : 20 },
    children: [
      trecho(rotulo, {
        fonte: FONTE_DO_ROTULO,
        italico: true,
        tamanho: principal ? 26 : 20,
        cor: principal ? PRETO : VERDE_ROTULO,
      }),
      new TextRun({ text: "\t" }),
      trecho(valor, { tamanho: principal ? 24 : 22, negrito: principal }),
    ],
  });
}

/**
 * A faixa verde e o bloco do assunto, numa tabela so de duas linhas.
 *
 * Uma tabela, e nao a faixa no cabecalho da pagina e o bloco no corpo: as duas
 * linhas — a branca dentro da faixa e a preta que desce dela — sao a mesma
 * divisa de coluna, e so assim ficam no mesmo prumo em qualquer leitor. A
 * tabela recua ate a borda da pagina (`indent` negativo do tamanho da margem)
 * para a faixa encostar nela, como no modelo.
 */
function cabecalho(dados: DadosDoDocumento) {
  const larguraTotal = LARGURA_DA_PAGINA - MARGEM_DIREITA;
  const larguraDoBloco = larguraTotal - LINHA;
  const larguraDoResto = larguraDoBloco - LARGURA_DO_ANO;

  const linhaBranca = { style: BorderStyle.SINGLE, size: 12, color: BRANCO };
  const linhaPreta = { style: BorderStyle.SINGLE, size: 12, color: PRETO };
  const verde = { type: ShadingType.CLEAR, color: "auto", fill: VERDE };

  const vazio = () => new Paragraph({ children: [] });

  return new Table({
    width: { size: larguraTotal, type: WidthType.DXA },
    columnWidths: [LINHA, LARGURA_DO_ANO, larguraDoResto],
    indent: { size: -MARGEM_ESQUERDA, type: WidthType.DXA },
    layout: TableLayoutType.FIXED,
    borders: {
      ...SEM_BORDAS,
      insideHorizontal: SEM_BORDA,
      insideVertical: SEM_BORDA,
    },
    rows: [
      new TableRow({
        height: { value: ALTURA_DA_FAIXA, rule: HeightRule.EXACT },
        children: [
          new TableCell({
            width: { size: LINHA, type: WidthType.DXA },
            shading: verde,
            borders: SEM_BORDAS,
            children: [vazio()],
          }),
          new TableCell({
            width: { size: LARGURA_DO_ANO, type: WidthType.DXA },
            shading: verde,
            borders: { ...SEM_BORDAS, left: linhaBranca },
            verticalAlign: VerticalAlignTable.BOTTOM,
            margins: { left: RECUO, bottom: 60 },
            children: [
              new Paragraph({
                children: [
                  trecho(dados.data.slice(0, 4), {
                    fonte: FONTE_DO_ANO,
                    tamanho: 72,
                    negrito: true,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: larguraDoResto, type: WidthType.DXA },
            borders: SEM_BORDAS,
            children: [vazio()],
          }),
        ],
      }),
      new TableRow({
        children: [
          new TableCell({
            width: { size: LINHA, type: WidthType.DXA },
            borders: SEM_BORDAS,
            children: [vazio()],
          }),
          new TableCell({
            width: { size: larguraDoBloco, type: WidthType.DXA },
            columnSpan: 2,
            borders: { ...SEM_BORDAS, left: linhaPreta },
            margins: { left: RECUO, top: 480, bottom: 360 },
            children: [
              linhaDoCabecalho("ASSUNTO:", dados.assunto, true),
              linhaDoCabecalho("CONTRATO:", dados.posto.nome),
              linhaDoCabecalho("DATA:", formatarData(dados.data)),
            ],
          }),
        ],
      }),
    ],
  });
}

/** O titulo de uma secao do corpo, no mesmo estilo dos rotulos do cabecalho. */
function tituloDaSecao(texto: string) {
  return new Paragraph({
    keepNext: true,
    spacing: { before: 360, after: 120 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF", space: 4 } },
    children: [
      trecho(texto, { fonte: FONTE_DO_ROTULO, italico: true, tamanho: 20, cor: VERDE_ROTULO }),
    ],
  });
}

/**
 * O ocorrido em paragrafos: linha em branco separa paragrafo, quebra simples
 * continua o mesmo. E como a pessoa escreveu no `<textarea>`.
 */
function paragrafosDaDescricao(descricao: string) {
  return descricao.split(/\n{2,}/).map(
    (bloco) =>
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { after: 160, line: 300 },
        children: bloco.split("\n").map(
          (linha, indice) =>
            new TextRun({
              text: linha,
              font: FONTE,
              size: 22,
              color: PRETO,
              break: indice > 0 ? 1 : undefined,
            }),
        ),
      }),
  );
}

/** O tamanho em que a imagem entra: inteira, sem distorcer, dentro da area util. */
function tamanhoNoDocumento(largura: number, altura: number) {
  const escala = Math.min(1, LARGURA_MAXIMA_DA_IMAGEM / largura, ALTURA_MAXIMA_DA_IMAGEM / altura);

  return {
    width: Math.max(1, Math.round(largura * escala)),
    height: Math.max(1, Math.round(altura * escala)),
  };
}

function blocoDaEvidencia(evidencia: EvidenciaDoDocumento, indice: number, total: number) {
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 240, after: 80 },
      children: [
        new ImageRun({
          type: evidencia.tipoMime === "image/png" ? "png" : "jpg",
          data: evidencia.conteudo,
          transformation: tamanhoNoDocumento(evidencia.largura, evidencia.altura),
          altText: {
            name: evidencia.nome,
            title: `Evidencia ${indice + 1}`,
            description: evidencia.nome,
          },
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 240 },
      children: [
        trecho(`Evidência ${indice + 1} de ${total}`, { tamanho: 18, cor: CINZA, italico: true }),
        trecho(` · ${evidencia.nome}`, { tamanho: 18, cor: CINZA }),
      ],
    }),
  ];
}

/**
 * Rodape de todas as paginas: quem registrou, quando, e a paginacao. O "quando"
 * vai no fuso do portal (`formatarInstante`), e nao no do servidor.
 */
function rodape(dados: DadosDoDocumento) {
  const autoria = dados.registradoPor
    ? `Registrado por ${dados.registradoPor} em ${formatarInstante(dados.registradoEm)}`
    : `Registrado em ${formatarInstante(dados.registradoEm)}`;

  return new Footer({
    children: [
      // O tamanho e a cor vem do estilo, e nao do trecho: o numero da pagina e
      // um campo, e o LibreOffice desenha o resultado dele com a fonte do
      // paragrafo, ignorando a do trecho.
      new Paragraph({
        style: ESTILO_DO_RODAPE,
        tabStops: [{ type: TabStopType.RIGHT, position: LARGURA_UTIL }],
        border: { top: { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF", space: 6 } },
        children: [
          new TextRun({ text: autoria }),
          new TextRun({
            children: ["\tPágina ", PageNumber.CURRENT, " de ", PageNumber.TOTAL_PAGES],
          }),
        ],
      }),
    ],
  });
}

/**
 * O cabecalho das paginas seguintes: o assunto e o contrato numa linha discreta.
 *
 * Ele tambem e o que da a margem de cima a essas paginas. A primeira pagina
 * precisa da faixa verde encostada no topo, entao a secao nao tem margem
 * superior; nas demais, o Word e o LibreOffice empurram o corpo para baixo do
 * cabecalho, e e esta linha que ocupa o lugar da margem.
 */
function cabecalhoDasSeguintes(dados: DadosDoDocumento) {
  return new Header({
    children: [
      new Paragraph({
        // O cabecalho comeca no topo da pagina (`header: 0`, para a primeira
        // pagina poder comecar ali); e este `before` que o desce.
        spacing: { before: 680, after: 480 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF", space: 4 } },
        children: [
          trecho(`${dados.assunto} · ${dados.posto.nome} · ${formatarData(dados.data)}`, {
            tamanho: 16,
            cor: CINZA,
          }),
        ],
      }),
    ],
  });
}

/**
 * A primeira pagina nao tem cabecalho: e a faixa verde, do corpo, que ocupa o
 * topo. O paragrafo vazio e obrigatorio no formato, entao ele vai com altura
 * minima — qualquer altura dele empurraria a faixa para baixo.
 */
function cabecalhoDaPrimeira() {
  return new Header({
    children: [
      new Paragraph({
        spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT },
        children: [new TextRun({ text: "", size: 2 })],
      }),
    ],
  });
}

export async function gerarDocumentoDaOcorrencia(dados: DadosDoDocumento): Promise<Uint8Array> {
  const documento = new Document({
    creator: dados.registradoPor ?? "Portal TG",
    title: dados.assunto,
    description: `Ocorrencia de ${formatarData(dados.data)} — ${dados.posto.codigo} ${dados.posto.nome}`,
    styles: {
      default: { document: { run: { font: FONTE, size: 22, color: PRETO } } },
      paragraphStyles: [
        {
          id: ESTILO_DO_RODAPE,
          name: "Rodape da ocorrencia",
          run: { font: FONTE, size: 16, color: CINZA },
        },
      ],
    },
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: { width: LARGURA_DA_PAGINA, height: 16838 },
            margin: {
              top: 0,
              bottom: MARGEM_INFERIOR,
              left: MARGEM_ESQUERDA,
              right: MARGEM_DIREITA,
              header: 0,
              footer: 567,
            },
          },
        },
        headers: { first: cabecalhoDaPrimeira(), default: cabecalhoDasSeguintes(dados) },
        footers: { first: rodape(dados), default: rodape(dados) },
        children: [
          cabecalho(dados),
          tituloDaSecao("DESCRIÇÃO DO OCORRIDO"),
          ...paragrafosDaDescricao(dados.descricao),
          ...(dados.evidencias.length > 0
            ? [
                tituloDaSecao(
                  dados.evidencias.length === 1
                    ? "EVIDÊNCIA"
                    : `EVIDÊNCIAS (${dados.evidencias.length})`,
                ),
                ...dados.evidencias.flatMap((evidencia, indice) =>
                  blocoDaEvidencia(evidencia, indice, dados.evidencias.length),
                ),
              ]
            : []),
        ],
      },
    ],
  });

  return new Uint8Array(await Packer.toBuffer(documento));
}

/**
 * `ocorrencia-2026-11-28-GP01-alteracao-de-escala.docx`: data primeiro, para a
 * pasta de downloads ordenar sozinha. So ASCII — o nome vai no
 * `Content-Disposition` sem `filename*`.
 */
export function nomeDoDocumento(dados: Pick<DadosDoDocumento, "data" | "posto" | "assunto">) {
  const trecho = (texto: string) =>
    texto
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

  const partes = [
    "ocorrencia",
    dados.data,
    trecho(dados.posto.codigo),
    trecho(dados.assunto).slice(0, 40).replace(/-+$/, ""),
  ].filter(Boolean);

  return `${partes.join("-")}.docx`;
}
