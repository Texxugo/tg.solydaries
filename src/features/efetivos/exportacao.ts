import "server-only";

import ExcelJS from "exceljs";

import { formatarData } from "@/features/competencias/periodo";

import type { ExcecaoDoLancamento, LancamentoDoPeriodo } from "./types";

/**
 * A planilha dos lancamentos de um periodo: uma linha por lancamento, com
 * data, posto, nome, local, entrada, saida e as observacoes da excecao — na
 * ordem da lista do dia (data, posto, entrada, nome), com filtro automatico.
 *
 * A data vai como **data de verdade** (numero de serie com formato
 * `dd/mm/aaaa`), como na planilha das movimentacoes: assim ela ordena e filtra
 * como data no Excel.
 *
 * `server-only`: o `exceljs` e grande e so faz sentido no servidor.
 */

const FONTE = { name: "Calibri", size: 10 } as const;
const CINZA = "FFE5E7EB";

/** Dias entre 30/12/1899 (o zero do Excel) e 01/01/1970. */
const EPOCA_DO_EXCEL = 25569;

/** `YYYY-MM-DD` como numero de serie do Excel — sem `Date` local, e sem fuso no caminho. */
function serieDaData(data: string) {
  const [ano, mes, dia] = data.split("-").map(Number);
  return Date.UTC(ano, mes - 1, dia) / 86_400_000 + EPOCA_DO_EXCEL;
}

/**
 * As observacoes da excecao por extenso: o tipo, o que ele pede (quem faltou,
 * com quem trocou, de que posto veio) e a observacao digitada. Sem excecao, a
 * celula fica em branco — dia normal nao tem o que observar.
 */
function observacoesDaExcecao(excecao: ExcecaoDoLancamento | null) {
  if (!excecao) {
    return "";
  }

  const detalhes = [
    excecao.comportamento === "cobertura" && excecao.contraparte
      ? `faltou ${excecao.contraparte.nome}`
      : null,
    excecao.comportamento === "troca" && excecao.contraparte
      ? `trocou com ${excecao.contraparte.nome}`
      : null,
    excecao.comportamento === "troca" && excecao.postoOrigem
      ? `veio de ${excecao.postoOrigem.codigo}`
      : null,
    excecao.observacao,
  ].filter(Boolean);

  return detalhes.length > 0 ? `${excecao.tipo}: ${detalhes.join(" · ")}` : excecao.tipo;
}

const COLUNAS = [
  { titulo: "DATA", largura: 11 },
  { titulo: "POSTO", largura: 10 },
  { titulo: "NOME", largura: 34 },
  { titulo: "LOCAL", largura: 16 },
  { titulo: "ENTRADA", largura: 9 },
  { titulo: "SAIDA", largura: 9 },
  { titulo: "OBSERVACOES", largura: 60 },
] as const;

export async function gerarPlanilhaDosLancamentos(dados: {
  geradoPor: string;
  de: string;
  ate: string;
  lancamentos: LancamentoDoPeriodo[];
}): Promise<Uint8Array> {
  const livro = new ExcelJS.Workbook();
  livro.creator = dados.geradoPor;
  livro.created = new Date();
  livro.title = `Efetivos ${formatarData(dados.de)} a ${formatarData(dados.ate)}`;

  const aba = livro.addWorksheet("Efetivos", { views: [{ state: "frozen", ySplit: 1 }] });

  aba.columns = COLUNAS.map((coluna, indice) => ({
    header: coluna.titulo,
    width: coluna.largura,
    style: {
      font: FONTE,
      // Texto em tudo menos a data: "0730" e "07:30" nao viram numero nem hora.
      numFmt: indice === 0 ? "dd/mm/yyyy" : "@",
      alignment: { vertical: "top", wrapText: indice === COLUNAS.length - 1 },
    },
  }));

  for (const lancamento of dados.lancamentos) {
    aba.addRow([
      serieDaData(lancamento.data),
      lancamento.posto.codigo,
      lancamento.freelancer ? `${lancamento.nome} (freelancer)` : lancamento.nome,
      lancamento.local,
      lancamento.entrada,
      lancamento.saida,
      observacoesDaExcecao(lancamento.excecao),
    ]);
  }

  const cabecalho = aba.getRow(1);
  cabecalho.font = { ...FONTE, bold: true };
  cabecalho.eachCell((celula) => {
    celula.numFmt = "@";
    celula.fill = { type: "pattern", pattern: "solid", fgColor: { argb: CINZA } };
  });

  aba.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: COLUNAS.length },
  };

  return new Uint8Array(await livro.xlsx.writeBuffer());
}

/** `efetivos-2026-11-01-a-2026-11-30[-GP01].xlsx`: ordena certo numa pasta. */
export function nomeDaPlanilhaDosLancamentos(de: string, ate: string, codigoDoPosto?: string) {
  const periodo = de === ate ? de : `${de}-a-${ate}`;
  return `efetivos-${periodo}${codigoDoPosto ? `-${codigoDoPosto}` : ""}.xlsx`;
}
