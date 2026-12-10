import "server-only";

import { asc, desc, eq, inArray } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import {
  efetivosExtraidos,
  extracoesEfetivo,
  freelancers,
  funcionarios,
  locais,
  mensagensEfetivo,
  postos,
  relatoriosEfetivo,
} from "@/db/schema";
import { FUSO_DO_PORTAL, formatarData } from "@/features/competencias/periodo";

import {
  EXCECOES_EXTRAIDAS,
  EXTRACOES_NA_TELA,
  type ExtracaoNaTela,
  type RegistroExtraidoNaTela,
  type RelatorioExtraidoNaTela,
} from "./types";

/**
 * As extracoes de um grupo, para a tela do grupo: o que o job leu, quando, com
 * que resultado, e os relatorios a confirmar de cada leitura.
 *
 * Extracao e mensagem valem pela data, como o lancamento de efetivo: nenhuma
 * leitura daqui passa pela competencia.
 */

const formatoDoInstante = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_DO_PORTAL,
  dateStyle: "short",
  timeStyle: "short",
});

const formatoDaHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_DO_PORTAL,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const formatoDeNumero = new Intl.NumberFormat("pt-BR");

/** "06:00:00" -> "06:00". */
function hora(valor: string | null) {
  return valor ? valor.slice(0, 5) : null;
}

export async function listarExtracoesDoGrupo(grupoId: string): Promise<ExtracaoNaTela[]> {
  await connection();

  const extracoes = await db
    .select()
    .from(extracoesEfetivo)
    .where(eq(extracoesEfetivo.grupoEfetivoId, grupoId))
    .orderBy(desc(extracoesEfetivo.iniciadaEm))
    .limit(EXTRACOES_NA_TELA);

  if (extracoes.length === 0) {
    return [];
  }

  const relatorios = await db
    .select({
      id: relatoriosEfetivo.id,
      extracaoId: relatoriosEfetivo.extracaoId,
      status: relatoriosEfetivo.status,
      postoTexto: relatoriosEfetivo.postoTexto,
      postoCodigo: postos.codigo,
      postoNome: postos.nome,
      data: relatoriosEfetivo.data,
      dataInferida: relatoriosEfetivo.dataInferida,
      periodo: relatoriosEfetivo.periodo,
      cidade: relatoriosEfetivo.cidade,
      lideranca: relatoriosEfetivo.lideranca,
      alertas: relatoriosEfetivo.alertas,
      enviadaEm: mensagensEfetivo.enviadaEm,
    })
    .from(relatoriosEfetivo)
    .leftJoin(postos, eq(postos.id, relatoriosEfetivo.postoId))
    .leftJoin(mensagensEfetivo, eq(mensagensEfetivo.id, relatoriosEfetivo.mensagemId))
    .where(
      inArray(
        relatoriosEfetivo.extracaoId,
        extracoes.map((extracao) => extracao.id),
      ),
    )
    .orderBy(asc(relatoriosEfetivo.ordem));

  const registros =
    relatorios.length === 0
      ? []
      : await db
          .select({
            id: efetivosExtraidos.id,
            relatorioId: efetivosExtraidos.relatorioId,
            localTexto: efetivosExtraidos.localTexto,
            localNome: locais.nome,
            vaga: efetivosExtraidos.vaga,
            funcionarioTexto: efetivosExtraidos.funcionarioTexto,
            funcionarioNome: funcionarios.nome,
            freelancerNome: freelancers.nome,
            possivelFreelancer: efetivosExtraidos.possivelFreelancer,
            horaEntrada: efetivosExtraidos.horaEntrada,
            horaSaida: efetivosExtraidos.horaSaida,
            escala: efetivosExtraidos.escala,
            excecao: efetivosExtraidos.excecao,
            excecaoCobrindo: efetivosExtraidos.excecaoCobrindo,
            excecaoTextoOriginal: efetivosExtraidos.excecaoTextoOriginal,
            confianca: efetivosExtraidos.confianca,
          })
          .from(efetivosExtraidos)
          .leftJoin(locais, eq(locais.id, efetivosExtraidos.localId))
          .leftJoin(funcionarios, eq(funcionarios.id, efetivosExtraidos.funcionarioId))
          .leftJoin(freelancers, eq(freelancers.id, efetivosExtraidos.freelancerId))
          .where(
            inArray(
              efetivosExtraidos.relatorioId,
              relatorios.map((relatorio) => relatorio.id),
            ),
          )
          .orderBy(asc(efetivosExtraidos.ordem));

  const registrosPorRelatorio = new Map<string, RegistroExtraidoNaTela[]>();

  for (const registro of registros) {
    const entrada = hora(registro.horaEntrada);
    const saida = hora(registro.horaSaida);
    const excecao = registro.excecao
      ? [
          EXCECOES_EXTRAIDAS[registro.excecao],
          registro.excecaoCobrindo,
          registro.excecaoTextoOriginal ? `"${registro.excecaoTextoOriginal}"` : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : null;

    const lista = registrosPorRelatorio.get(registro.relatorioId) ?? [];
    lista.push({
      id: registro.id,
      local: registro.localNome ?? registro.localTexto,
      localCasado: registro.localNome !== null,
      vaga: registro.vaga,
      pessoa: registro.funcionarioNome ?? registro.freelancerNome ?? registro.funcionarioTexto,
      pessoaCasada: registro.funcionarioNome !== null || registro.freelancerNome !== null,
      freelancer: registro.freelancerNome !== null,
      possivelFreelancer: registro.possivelFreelancer,
      horario: entrada || saida ? `${entrada ?? "?"}-${saida ?? "?"}` : null,
      escala: registro.escala,
      excecao,
      confianca: registro.confianca,
    });
    registrosPorRelatorio.set(registro.relatorioId, lista);
  }

  const relatoriosPorExtracao = new Map<string, RelatorioExtraidoNaTela[]>();

  for (const relatorio of relatorios) {
    const lista = relatoriosPorExtracao.get(relatorio.extracaoId) ?? [];
    lista.push({
      id: relatorio.id,
      status: relatorio.status,
      posto: relatorio.postoCodigo
        ? `${relatorio.postoCodigo} · ${relatorio.postoNome}`
        : (relatorio.postoTexto ?? "Posto nao citado"),
      postoCasado: relatorio.postoCodigo !== null,
      data: formatarData(relatorio.data),
      dataInferida: relatorio.dataInferida,
      periodo: relatorio.periodo,
      cidade: relatorio.cidade,
      horaDaMensagem: relatorio.enviadaEm ? formatoDaHora.format(relatorio.enviadaEm) : null,
      lideranca: relatorio.lideranca.map(
        (lider) => `${lider.papel === "lider" ? "Lider" : "Supervisor"}: ${lider.nome}`,
      ),
      alertas: relatorio.alertas,
      registros: registrosPorRelatorio.get(relatorio.id) ?? [],
    });
    relatoriosPorExtracao.set(relatorio.extracaoId, lista);
  }

  return extracoes.map((extracao) => ({
    id: extracao.id,
    dia: formatarData(extracao.dia),
    diaIso: extracao.dia,
    status: extracao.status,
    iniciadaEm: formatoDoInstante.format(extracao.iniciadaEm),
    mensagens: extracao.mensagens,
    modelo: extracao.modeloResposta ?? extracao.modelo,
    erro: extracao.erro,
    tokens:
      extracao.tokensEntrada === null
        ? null
        : `${formatoDeNumero.format(
            extracao.tokensEntrada +
              (extracao.tokensCacheLeitura ?? 0) +
              (extracao.tokensCacheEscrita ?? 0),
          )} entrada (${formatoDeNumero.format(extracao.tokensCacheLeitura ?? 0)} do cache) · ${formatoDeNumero.format(extracao.tokensSaida ?? 0)} saida`,
    relatorios: relatoriosPorExtracao.get(extracao.id) ?? [],
  }));
}
