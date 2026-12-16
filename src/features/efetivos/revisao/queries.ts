import "server-only";

import { and, asc, count, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { connection } from "next/server";

import { db } from "@/db";
import {
  efetivoTipos,
  efetivos,
  efetivosExtraidos,
  extracoesEfetivo,
  freelancers,
  funcionarios,
  gruposEfetivo,
  locais as tabelaLocais,
  mensagensEfetivo,
  postos,
  relatoriosEfetivo,
  usuarios,
} from "@/db/schema";
import { dataNoPortal, formatarData } from "@/features/competencias/periodo";
import { EXCECOES_EXTRAIDAS } from "@/features/efetivos/extracao/types";
import {
  listarLocaisDoPosto,
  listarPostosDoLancamento,
  listarTiposDoLancamento,
} from "@/features/efetivos/queries";
import { valorDoFreelancer, valorDoFuncionario } from "@/features/extras/colaborador";

import { formatarInstante, formatarInstanteCurto } from "@/features/efetivos/coleta/instantes";
import { candidatosPorNome, casarLocal, casarPorNome, casarPosto, sugerirTipo } from "./sugestoes";
import {
  RELATORIOS_POR_PAGINA,
  type LancamentoDoRelatorio,
  type LinhaDaRevisao,
  type OpcoesDaRevisao,
  type PaginaDaFila,
  type RelatorioParaRevisar,
  type StatusDaFila,
} from "./types";

/**
 * Leituras da revisao dos relatorios extraidos do WhatsApp (fase 3).
 *
 * Como o lancamento de efetivo, tudo vale por data: nada aqui passa pela
 * competencia.
 */

/** "06:00:00" -> "06:00"; nulo vira campo vazio. */
function hora(valor: string | null) {
  return valor ? valor.slice(0, 5) : "";
}

/**
 * O registro precisa de olhar: pessoa ou local que nao casou, horario que nao
 * veio ou confianca baixa. E a mesma conta na fila e na tela.
 */
const registroPendente = sql`(
  (${efetivosExtraidos.funcionarioId} is null and ${efetivosExtraidos.freelancerId} is null)
  or ${efetivosExtraidos.localId} is null
  or ${efetivosExtraidos.horaEntrada} is null
  or ${efetivosExtraidos.horaSaida} is null
  or ${efetivosExtraidos.confianca} = 'baixa'
)`;

/** A ordem da fila: o dia mais recente primeiro, e no dia, a ordem de chegada. */
const ordemDaFila = [
  desc(relatoriosEfetivo.data),
  asc(mensagensEfetivo.enviadaEm),
  asc(relatoriosEfetivo.ordem),
  asc(relatoriosEfetivo.id),
];

export async function contarAConfirmar() {
  await connection();

  const [linha] = await db
    .select({ total: count() })
    .from(relatoriosEfetivo)
    .where(eq(relatoriosEfetivo.status, "a_confirmar"));

  return linha?.total ?? 0;
}

/**
 * A fila: os relatorios de um status, uma pagina. Pagina alem do fim cai na
 * ultima, como nas outras listas do portal.
 */
export async function listarFila(filtro: {
  status: StatusDaFila;
  pagina: number;
}): Promise<PaginaDaFila> {
  await connection();

  const [contagem, aConfirmar] = await Promise.all([
    db
      .select({ total: count() })
      .from(relatoriosEfetivo)
      .where(eq(relatoriosEfetivo.status, filtro.status)),
    filtro.status === "a_confirmar" ? Promise.resolve(null) : contarAConfirmar(),
  ]);

  const total = contagem[0]?.total ?? 0;
  const paginas = Math.max(1, Math.ceil(total / RELATORIOS_POR_PAGINA));
  const pagina = Math.min(Math.max(1, filtro.pagina), paginas);

  const registros = sql<number>`(
    select count(*)::int from ${efetivosExtraidos}
    where ${efetivosExtraidos.relatorioId} = ${relatoriosEfetivo.id}
  )`;
  const pendencias = sql<number>`(
    select count(*)::int from ${efetivosExtraidos}
    where ${efetivosExtraidos.relatorioId} = ${relatoriosEfetivo.id} and ${registroPendente}
  )`;

  const linhas = await db
    .select({
      id: relatoriosEfetivo.id,
      status: relatoriosEfetivo.status,
      data: relatoriosEfetivo.data,
      dataInferida: relatoriosEfetivo.dataInferida,
      postoTexto: relatoriosEfetivo.postoTexto,
      postoCodigo: postos.codigo,
      grupo: gruposEfetivo.nome,
      enviadaEm: mensagensEfetivo.enviadaEm,
      alertas: relatoriosEfetivo.alertas,
      registros,
      pendencias,
      revisor: usuarios.nome,
      revisadoEm: relatoriosEfetivo.revisadoEm,
    })
    .from(relatoriosEfetivo)
    .innerJoin(extracoesEfetivo, eq(extracoesEfetivo.id, relatoriosEfetivo.extracaoId))
    .innerJoin(gruposEfetivo, eq(gruposEfetivo.id, extracoesEfetivo.grupoEfetivoId))
    .leftJoin(postos, eq(postos.id, relatoriosEfetivo.postoId))
    .leftJoin(mensagensEfetivo, eq(mensagensEfetivo.id, relatoriosEfetivo.mensagemId))
    .leftJoin(usuarios, eq(usuarios.id, relatoriosEfetivo.revisadoPor))
    .where(eq(relatoriosEfetivo.status, filtro.status))
    .orderBy(...ordemDaFila)
    .limit(RELATORIOS_POR_PAGINA)
    .offset((pagina - 1) * RELATORIOS_POR_PAGINA);

  return {
    total,
    pagina,
    paginas,
    aConfirmar: aConfirmar ?? total,
    relatorios: linhas.map((linha) => ({
      id: linha.id,
      status: linha.status,
      data: formatarData(linha.data),
      dataInferida: linha.dataInferida,
      posto: linha.postoCodigo ?? (linha.postoTexto ? `"${linha.postoTexto}"` : "sem posto"),
      postoCasado: Boolean(linha.postoCodigo),
      grupo: linha.grupo,
      recebida: linha.enviadaEm ? formatarInstanteCurto(linha.enviadaEm) : null,
      registros: linha.registros,
      pendencias: linha.pendencias,
      alertas: linha.alertas.length,
      revisao: linha.revisadoEm
        ? { nome: linha.revisor, em: formatarInstante(linha.revisadoEm) }
        : null,
    })),
  };
}

/** O proximo a confirmar na ordem da fila, fora este. */
export async function proximoDaFila(id: string) {
  const [proximo] = await db
    .select({ id: relatoriosEfetivo.id })
    .from(relatoriosEfetivo)
    .leftJoin(mensagensEfetivo, eq(mensagensEfetivo.id, relatoriosEfetivo.mensagemId))
    .where(and(eq(relatoriosEfetivo.status, "a_confirmar"), ne(relatoriosEfetivo.id, id)))
    .orderBy(...ordemDaFila)
    .limit(1);

  return proximo?.id ?? null;
}

/**
 * Onde o relatorio esta na fila dos a confirmar: a posicao, o total e os
 * vizinhos, para o "1 de 4 ‹ ›" da barra. A fila e curta (o que chegou e nao
 * foi revisado), entao le os ids todos em vez de contar com janela.
 */
async function posicaoNaFila(id: string) {
  const fila = await db
    .select({ id: relatoriosEfetivo.id })
    .from(relatoriosEfetivo)
    .leftJoin(mensagensEfetivo, eq(mensagensEfetivo.id, relatoriosEfetivo.mensagemId))
    .where(eq(relatoriosEfetivo.status, "a_confirmar"))
    .orderBy(...ordemDaFila);

  const indice = fila.findIndex((item) => item.id === id);

  if (indice < 0) {
    return null;
  }

  return {
    posicao: indice + 1,
    total: fila.length,
    anteriorId: fila[indice - 1]?.id ?? null,
    proximoId: fila[indice + 1]?.id ?? null,
  };
}

/** O que a confirmacao gravou, com o lancamento como esta hoje (pode ter sido corrigido). */
async function lancamentosDoRelatorio(id: string): Promise<LancamentoDoRelatorio[]> {
  const linhas = await db
    .select({
      id: efetivos.id,
      funcionario: funcionarios.nome,
      freelancer: freelancers.nome,
      local: tabelaLocais.nome,
      entrada: efetivos.horaEntrada,
      saida: efetivos.horaSaida,
      tipo: efetivoTipos.rotulo,
      observacao: efetivos.observacao,
      extraido: efetivosExtraidos.id,
    })
    .from(efetivos)
    .innerJoin(tabelaLocais, eq(tabelaLocais.id, efetivos.localId))
    .leftJoin(funcionarios, eq(funcionarios.id, efetivos.funcionarioId))
    .leftJoin(freelancers, eq(freelancers.id, efetivos.freelancerId))
    .leftJoin(efetivoTipos, eq(efetivoTipos.id, efetivos.tipoId))
    .leftJoin(efetivosExtraidos, eq(efetivosExtraidos.efetivoId, efetivos.id))
    .where(eq(efetivos.relatorioEfetivoId, id))
    .orderBy(asc(efetivosExtraidos.ordem), asc(efetivos.criadoEm));

  return linhas.map((linha) => ({
    id: linha.id,
    nome: linha.funcionario ?? linha.freelancer ?? "—",
    local: linha.local,
    horario: `${hora(linha.entrada)}-${hora(linha.saida)}`,
    excecao: linha.tipo ? [linha.tipo, linha.observacao].filter(Boolean).join(" · ") : null,
    acrescentado: !linha.extraido,
  }));
}

/**
 * Um relatorio pronto para revisar: o que o Claude leu, o que o portal sugere
 * onde ele nao casou, e as listas do formulario. `null` e "nao existe".
 *
 * As sugestoes (`sugestoes.ts`) so entram onde o Claude deixou vazio, e a linha
 * diz que foram sugeridas: o casamento do Claude vem com a mensagem inteira no
 * contexto, e o daqui e so o nome.
 */
export async function obterRelatorioParaRevisar(
  id: string,
): Promise<{ relatorio: RelatorioParaRevisar; opcoes: OpcoesDaRevisao } | null> {
  await connection();

  const [linha] = await db
    .select({
      relatorio: relatoriosEfetivo,
      grupoId: gruposEfetivo.id,
      grupoNome: gruposEfetivo.nome,
      grupoPostoId: gruposEfetivo.postoId,
      mensagemId: mensagensEfetivo.id,
      texto: mensagensEfetivo.texto,
      remetenteNome: mensagensEfetivo.remetenteNome,
      remetenteTelefone: mensagensEfetivo.remetenteTelefone,
      enviadaEm: mensagensEfetivo.enviadaEm,
      editadaEm: mensagensEfetivo.editadaEm,
      imagemStatus: mensagensEfetivo.imagemStatus,
      revisor: usuarios.nome,
    })
    .from(relatoriosEfetivo)
    .innerJoin(extracoesEfetivo, eq(extracoesEfetivo.id, relatoriosEfetivo.extracaoId))
    .innerJoin(gruposEfetivo, eq(gruposEfetivo.id, extracoesEfetivo.grupoEfetivoId))
    .leftJoin(mensagensEfetivo, eq(mensagensEfetivo.id, relatoriosEfetivo.mensagemId))
    .leftJoin(usuarios, eq(usuarios.id, relatoriosEfetivo.revisadoPor))
    .where(eq(relatoriosEfetivo.id, id));

  if (!linha) {
    return null;
  }

  const { relatorio } = linha;

  const registros = await db
    .select({
      extraido: efetivosExtraidos,
      funcionarioNome: funcionarios.nome,
      freelancerNome: freelancers.nome,
    })
    .from(efetivosExtraidos)
    .leftJoin(funcionarios, eq(funcionarios.id, efetivosExtraidos.funcionarioId))
    .leftJoin(freelancers, eq(freelancers.id, efetivosExtraidos.freelancerId))
    .where(eq(efetivosExtraidos.relatorioId, id))
    .orderBy(asc(efetivosExtraidos.ordem));

  const postosAtivos = await listarPostosDoLancamento();

  // O posto: o que o Claude casou (se ainda ativo), o que o nome sugere, e por
  // fim o do grupo — que o proprio prompt ja usa quando a mensagem nao cita.
  let postoId = postosAtivos.some((posto) => posto.id === relatorio.postoId)
    ? (relatorio.postoId ?? "")
    : "";
  let postoSugerido = false;

  if (!postoId) {
    const sugerido =
      casarPosto(relatorio.postoTexto, postosAtivos) ??
      postosAtivos.find((posto) => posto.id === linha.grupoPostoId) ??
      null;

    if (sugerido) {
      postoId = sugerido.id;
      postoSugerido = true;
    }
  }

  const [locais, tipos, lancadosNoDia, jaConfirmado, lancados, fila] = await Promise.all([
    listarLocaisDoPosto(postoId || null),
    listarTiposDoLancamento([]),
    postoId
      ? db
          .select({ funcionarioId: efetivos.funcionarioId, freelancerId: efetivos.freelancerId })
          .from(efetivos)
          .where(and(eq(efetivos.data, relatorio.data), eq(efetivos.postoId, postoId)))
      : Promise.resolve([]),
    relatorio.mensagemId
      ? db
          .select({ id: relatoriosEfetivo.id, em: relatoriosEfetivo.revisadoEm })
          .from(relatoriosEfetivo)
          .where(
            and(
              eq(relatoriosEfetivo.mensagemId, relatorio.mensagemId),
              eq(relatoriosEfetivo.status, "confirmado"),
              ne(relatoriosEfetivo.id, id),
            ),
          )
          .orderBy(desc(relatoriosEfetivo.revisadoEm))
          .limit(1)
      : Promise.resolve([]),
    relatorio.status === "confirmado" ? lancamentosDoRelatorio(id) : Promise.resolve([]),
    relatorio.status === "a_confirmar" ? posicaoNaFila(id) : Promise.resolve(null),
  ]);

  // Os nomes do cadastro so sao lidos se algo precisar ser casado por nome:
  // pessoa que o Claude nao casou, quem faltou, lider sem pessoa.
  const precisaDeNomes =
    registros.some(
      ({ extraido }) =>
        (!extraido.funcionarioId && !extraido.freelancerId) || extraido.excecaoCobrindo,
    ) || relatorio.lideranca.some((lider) => !lider.pessoa);

  const pessoasAtivas = precisaDeNomes
    ? [
        ...(
          await db
            .select({ id: funcionarios.id, nome: funcionarios.nome })
            .from(funcionarios)
            .where(eq(funcionarios.ativo, true))
        ).map((pessoa) => ({ valor: valorDoFuncionario(pessoa.id), nome: pessoa.nome })),
        ...(
          await db
            .select({ id: freelancers.id, nome: freelancers.nome })
            .from(freelancers)
            .where(eq(freelancers.ativo, true))
        ).map((pessoa) => ({ valor: valorDoFreelancer(pessoa.id), nome: pessoa.nome })),
      ]
    : [];

  // Nome de quem o Claude casou como lider: o jsonb guarda so o par f:/l:.
  const lideresCasados = relatorio.lideranca.flatMap((lider) =>
    lider.pessoa?.startsWith("f:") ? [lider.pessoa.slice(2)] : [],
  );
  const nomesDosLideres = new Map(
    lideresCasados.length
      ? (
          await db
            .select({ id: funcionarios.id, nome: funcionarios.nome })
            .from(funcionarios)
            .where(inArray(funcionarios.id, lideresCasados))
        ).map((pessoa) => [valorDoFuncionario(pessoa.id), pessoa.nome])
      : [],
  );

  const jaNoDia = new Set(
    lancadosNoDia.map((lancado) =>
      lancado.funcionarioId
        ? valorDoFuncionario(lancado.funcionarioId)
        : valorDoFreelancer(lancado.freelancerId ?? ""),
    ),
  );

  const linhas = registros.map(({ extraido, funcionarioNome, freelancerNome }): LinhaDaRevisao => {
    const notas: string[] = [];

    let pessoa = extraido.funcionarioId
      ? { valor: valorDoFuncionario(extraido.funcionarioId), nome: funcionarioNome ?? "" }
      : extraido.freelancerId
        ? { valor: valorDoFreelancer(extraido.freelancerId), nome: freelancerNome ?? "" }
        : null;
    let pessoaSugerida = false;

    let possiveis = 0;

    if (!pessoa) {
      const candidatos = candidatosPorNome(extraido.funcionarioTexto, pessoasAtivas);

      if (candidatos.length === 1) {
        pessoa = candidatos[0];
        pessoaSugerida = true;
      } else {
        possiveis = candidatos.length;
      }
    }

    let localId = locais.some((local) => local.id === extraido.localId)
      ? (extraido.localId ?? "")
      : "";
    let localSugerido = false;

    if (!localId) {
      localId = casarLocal(extraido.localTexto, locais)?.id ?? "";
      localSugerido = Boolean(localId);
    }

    let tipoId = "";
    let tipoSugerido = false;

    if (extraido.excecao) {
      const tipoDoClaude = tipos.find((tipo) => tipo.id === extraido.excecaoTipoId);

      if (tipoDoClaude) {
        tipoId = tipoDoClaude.id;
      } else {
        tipoId = sugerirTipo(extraido.excecao, tipos)?.id ?? "";
        tipoSugerido = Boolean(tipoId);
      }
    }

    const contraparte = extraido.excecaoCobrindo
      ? casarPorNome(extraido.excecaoCobrindo, pessoasAtivas)
      : null;

    const entrada = hora(extraido.horaEntrada);
    const saida = hora(extraido.horaSaida);

    if (!entrada || !saida) {
      notas.push("A mensagem não trouxe o horário completo.");
    }

    const semPessoa = !pessoa;
    const vagaSemEfetivo = extraido.excecao === "sem_cobertura";

    if (vagaSemEfetivo) {
      notas.push(
        semPessoa
          ? "Vaga sem efetivo: para lançar a falta, escolha quem faltou."
          : "Falta sem cobertura.",
      );
    }

    if (!pessoa && extraido.possivelFreelancer) {
      notas.push("Nome fora do cadastro: possível freelancer.");
    }

    // Ja lancada vira etiqueta na linha, e nao nota.
    const jaLancada = pessoa ? jaNoDia.has(pessoa.valor) : false;

    return {
      chave: extraido.id,
      extraidoId: extraido.id,
      // Vaga sem efetivo e sem nome nao tem o que lancar ate alguem escolher.
      incluir: !jaLancada && !(vagaSemEfetivo && semPessoa),
      pessoa,
      pessoaTexto: extraido.funcionarioTexto,
      possiveis,
      possivelFreelancer: extraido.possivelFreelancer,
      localId,
      localTexto: extraido.localTexto,
      vaga: extraido.vaga,
      entrada,
      saida,
      escala: extraido.escala,
      tipoId,
      excecaoLida: extraido.excecao
        ? [
            EXCECOES_EXTRAIDAS[extraido.excecao],
            extraido.excecaoCobrindo ? `cobrindo ${extraido.excecaoCobrindo}` : null,
          ]
            .filter(Boolean)
            .join(" · ")
        : null,
      contraparte,
      contraparteTexto: extraido.excecaoCobrindo,
      postoOrigemId: "",
      // O texto original da excecao vira a observacao: e o que o lider escreveu.
      observacao: (extraido.excecaoTextoOriginal ?? "").slice(0, 280),
      confianca: extraido.confianca,
      jaLancada,
      lancado: Boolean(extraido.efetivoId),
      sugerido: {
        pessoa: pessoaSugerida,
        local: localSugerido,
        contraparte: Boolean(contraparte),
        tipo: tipoSugerido,
      },
      notas,
    };
  });

  return {
    opcoes: { postos: postosAtivos, locais, tipos },
    relatorio: {
      id: relatorio.id,
      status: relatorio.status,
      revisao: relatorio.revisadoEm
        ? { nome: linha.revisor, em: formatarInstante(relatorio.revisadoEm) }
        : null,
      data: relatorio.data,
      dataInferida: relatorio.dataInferida,
      postoId,
      postoTexto: relatorio.postoTexto,
      postoSugerido,
      cidade: relatorio.cidade,
      periodo: relatorio.periodo,
      alertas: relatorio.alertas,
      lideranca: relatorio.lideranca.map((lider) => {
        const pessoa = lider.pessoa
          ? { valor: lider.pessoa, nome: nomesDosLideres.get(lider.pessoa) ?? lider.nome }
          : casarPorNome(lider.nome, pessoasAtivas);

        return {
          papel: lider.papel === "lider" ? "Líder" : "Supervisor",
          nome: lider.nome,
          pessoa,
        };
      }),
      grupo: { id: linha.grupoId, nome: linha.grupoNome },
      mensagem:
        linha.mensagemId && linha.enviadaEm
          ? {
              id: linha.mensagemId,
              texto: linha.texto,
              remetente: linha.remetenteNome ?? linha.remetenteTelefone,
              recebida: formatarInstante(linha.enviadaEm),
              dia: dataNoPortal(linha.enviadaEm),
              editada: Boolean(linha.editadaEm),
              imagem: linha.imagemStatus === "baixada",
            }
          : null,
      jaConfirmadoAntes: jaConfirmado[0]
        ? {
            id: jaConfirmado[0].id,
            em: jaConfirmado[0].em ? formatarInstante(jaConfirmado[0].em) : "",
          }
        : null,
      linhas,
      lancados,
      fila,
    },
  };
}
