"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import {
  efetivos,
  efetivosExtraidos,
  locais,
  postos,
  relatoriosEfetivo,
  type EfetivoComportamento,
} from "@/db/schema";
import { exigirAcesso } from "@/features/auth/queries";
import { ehConflito, type Turno } from "@/features/efetivos/conflitos";
import { AREA_EFETIVOS } from "@/features/efetivos/types";
import {
  SEM_EXCECAO,
  cadastroValido,
  conferirExcecao,
  conflitosDosTurnos,
  pessoaValida,
  turnosDoLancamento,
  type DetalheDaExcecao,
} from "@/features/efetivos/validacao";

import { proximoDaFila } from "./queries";
import {
  cabecalhoDaRevisaoSchema,
  idRelatorioSchema,
  linhaDaRevisaoSchema,
  linhasDaRevisaoSchema,
  type LinhaConfirmada,
} from "./schema";
import { ROTA_REVISAO, hrefDoRelatorio, type RevisaoState } from "./types";

/**
 * Escritas da revisao dos relatorios extraidos (fase 3). So exporta funcoes
 * async (regra do "use server"); tipos e constantes estao em `types.ts`.
 */

const FALHA_GENERICA = "Nao foi possivel concluir a operacao. Tente novamente.";

function erro(mensagem: string, extra: Omit<RevisaoState, "status" | "mensagem"> = {}) {
  return { status: "error", mensagem, versao: Date.now(), ...extra } satisfies RevisaoState;
}

/** Para onde a tela vai depois de decidir: o proximo da fila, ou a fila. */
async function destinoDepoisDe(id: string) {
  const proximo = await proximoDaFila(id);
  return proximo ? hrefDoRelatorio(proximo) : ROTA_REVISAO;
}

/** Recusa vinda de dentro da transacao, antes de qualquer escrita. */
class RelatorioJaRevisado extends Error {}

/**
 * Confirma o relatorio: grava as linhas marcadas em `efetivos` e o relatorio
 * passa a `confirmado`.
 *
 * Cada linha passa pelas mesmas conferencias do lancamento um a um
 * (`validacao.ts`): pessoa, local e tipo ativos, e o que a excecao pede pelo
 * comportamento do tipo. O conflito de horario tambem e o mesmo — pede
 * confirmacao, e nao recusa — e alcanca ainda a mesma pessoa repetida no
 * proprio relatorio.
 *
 * A gravacao e uma transacao, com o relatorio travado (`for update`): duas
 * abas confirmando o mesmo relatorio gravam uma vez so. Linha que ja estava
 * lancada (mesma pessoa, posto, data e entrada) fica como esta, por
 * `on conflict do nothing`, como no rascunho de D-2. Cada lancamento leva o
 * relatorio, e o registro extraido leva o lancamento: e o par que a fase 4 le
 * como correcao.
 */
export async function confirmarRelatorio(
  _estadoAnterior: RevisaoState,
  formData: FormData,
): Promise<RevisaoState> {
  const usuario = await exigirAcesso(AREA_EFETIVOS);

  const cabecalho = cabecalhoDaRevisaoSchema.safeParse({
    relatorioId: String(formData.get("relatorioId") ?? ""),
    data: String(formData.get("data") ?? ""),
    postoId: String(formData.get("postoId") ?? ""),
  });

  if (!cabecalho.success) {
    const campos = z.flattenError(cabecalho.error).fieldErrors;

    return erro("Confira o posto e a data.", {
      erros: { data: campos.data?.[0], postoId: campos.postoId?.[0] },
    });
  }

  const { relatorioId, data, postoId } = cabecalho.data;

  let bruto: unknown;

  try {
    bruto = JSON.parse(String(formData.get("linhas") ?? "[]"));
  } catch {
    bruto = [];
  }

  const lista = linhasDaRevisaoSchema.safeParse(bruto);

  if (!lista.success) {
    return erro(lista.error.issues[0]?.message ?? "Linhas invalidas.");
  }

  // --- cada linha sozinha, para o erro voltar no lugar certo ----------------
  const errosPorLinha: Record<string, string> = {};
  const linhas: (LinhaConfirmada & { nome: string })[] = [];

  lista.data.forEach((item, indice) => {
    const chave =
      typeof item === "object" && item && "chave" in item ? String(item.chave) : `${indice}`;
    const nome =
      typeof item === "object" && item && "nome" in item ? String(item.nome).slice(0, 120) : "";
    const lida = linhaDaRevisaoSchema.safeParse(item);

    if (lida.success) {
      linhas.push({ ...lida.data, nome });
    } else {
      errosPorLinha[chave] = lida.error.issues[0]?.message ?? "Linha invalida";
    }
  });

  if (Object.keys(errosPorLinha).length > 0) {
    return erro("Confira as linhas destacadas.", { erros: { linhas: errosPorLinha } });
  }

  if (!(await cadastroValido(postos, postoId, false))) {
    return erro("Posto nao encontrado ou inativo.", {
      erros: { postoId: "Posto nao encontrado ou inativo" },
    });
  }

  const conferidas: {
    linha: (typeof linhas)[number];
    detalhe: DetalheDaExcecao;
    comportamento: EfetivoComportamento | null;
  }[] = [];

  for (const linha of linhas) {
    const [pessoaOk, localOk] = await Promise.all([
      pessoaValida(linha.pessoa, false),
      cadastroValido(locais, linha.localId, false),
    ]);

    if (!pessoaOk) {
      errosPorLinha[linha.chave] = "Pessoa nao encontrada ou inativa";
      continue;
    }

    if (!localOk) {
      errosPorLinha[linha.chave] = "Local nao encontrado ou inativo";
      continue;
    }

    if (!linha.tipoId) {
      conferidas.push({ linha, detalhe: SEM_EXCECAO, comportamento: null });
      continue;
    }

    const excecao = await conferirExcecao(
      {
        tipoId: linha.tipoId,
        contraparte: linha.contraparte,
        postoOrigemId: linha.postoOrigemId,
        observacao: linha.observacao,
      },
      { pessoaId: linha.pessoa.id, postoId },
    );

    if (!excecao.ok) {
      errosPorLinha[linha.chave] = excecao.mensagem;
      continue;
    }

    conferidas.push({ linha, detalhe: excecao.detalhe, comportamento: excecao.comportamento });
  }

  if (Object.keys(errosPorLinha).length > 0) {
    return erro("Confira as linhas destacadas.", { erros: { linhas: errosPorLinha } });
  }

  // --- conflito de horario --------------------------------------------------
  if (formData.get("confirmarConflito") !== "1") {
    const turnos: Turno[] = conferidas.flatMap(({ linha, detalhe, comportamento }) =>
      turnosDoLancamento({
        lancamentoId: `revisao:${linha.chave}`,
        data,
        postoId,
        pessoa: linha.pessoa,
        entrada: linha.entrada,
        saida: linha.saida,
        comportamento,
        detalhe,
        nome: linha.nome,
      }),
    );

    // A mesma pessoa duas vezes no relatorio, em horarios que se cruzam.
    const repetidas = new Set<string>();

    turnos.forEach((a, i) => {
      turnos.slice(i + 1).forEach((b) => {
        if (ehConflito(a, b)) {
          repetidas.add(
            `${a.nome || b.nome || "Uma pessoa"} aparece duas vezes neste relatorio em horarios que se cruzam`,
          );
        }
      });
    });

    const conflitos = [...repetidas, ...(await conflitosDosTurnos(data, turnos))];

    if (conflitos.length > 0) {
      return erro("Conflito de horario.", { conflitos });
    }
  }

  // --- gravacao -------------------------------------------------------------
  let gravados = 0;

  try {
    await db.transaction(async (tx) => {
      const [relatorio] = await tx
        .select({ status: relatoriosEfetivo.status })
        .from(relatoriosEfetivo)
        .where(eq(relatoriosEfetivo.id, relatorioId))
        .for("update");

      if (relatorio?.status !== "a_confirmar") {
        throw new RelatorioJaRevisado();
      }

      for (const { linha, detalhe } of conferidas) {
        const [criado] = await tx
          .insert(efetivos)
          .values({
            data,
            postoId,
            funcionarioId: linha.pessoa.tipo === "funcionario" ? linha.pessoa.id : null,
            freelancerId: linha.pessoa.tipo === "freelancer" ? linha.pessoa.id : null,
            localId: linha.localId,
            horaEntrada: linha.entrada,
            horaSaida: linha.saida,
            ...detalhe,
            relatorioEfetivoId: relatorioId,
            criadoPor: usuario.id,
          })
          .onConflictDoNothing()
          .returning({ id: efetivos.id });

        if (!criado) {
          continue;
        }

        gravados += 1;

        if (linha.extraidoId) {
          // Preso ao relatorio: um id de registro de outro relatorio, forjado
          // no POST, nao e tocado.
          await tx
            .update(efetivosExtraidos)
            .set({ efetivoId: criado.id })
            .where(
              and(
                eq(efetivosExtraidos.id, linha.extraidoId),
                eq(efetivosExtraidos.relatorioId, relatorioId),
              ),
            );
        }
      }

      await tx
        .update(relatoriosEfetivo)
        .set({ status: "confirmado", revisadoPor: usuario.id, revisadoEm: new Date() })
        .where(eq(relatoriosEfetivo.id, relatorioId));
    });
  } catch (falha) {
    if (falha instanceof RelatorioJaRevisado) {
      refresh();
      return erro("Este relatorio ja foi revisado (ou substituido por uma leitura nova).");
    }

    console.error("Falha ao confirmar relatorio de efetivo", falha);
    return erro(FALHA_GENERICA);
  }

  const pulados = conferidas.length - gravados;

  return {
    status: "success",
    mensagem:
      `${gravados} ${gravados === 1 ? "lancamento gravado" : "lancamentos gravados"}` +
      (pulados > 0
        ? ` (${pulados} ja ${pulados === 1 ? "estava lancado" : "estavam lancados"}).`
        : "."),
    destino: await destinoDepoisDe(relatorioId),
    versao: Date.now(),
  };
}

/**
 * Descarta o relatorio: nada e lancado. E o caminho do relatorio que nao era
 * efetivo (o Claude leu um aviso como escala) ou que repete outro ja
 * confirmado. Os registros ficam, para a fase 4 saber que a leitura foi
 * recusada.
 */
export async function descartarRelatorio(
  _estadoAnterior: RevisaoState,
  formData: FormData,
): Promise<RevisaoState> {
  const usuario = await exigirAcesso(AREA_EFETIVOS);

  const id = idRelatorioSchema.safeParse(String(formData.get("relatorioId") ?? ""));

  if (!id.success) {
    return erro("Relatorio invalido.");
  }

  try {
    const atualizados = await db
      .update(relatoriosEfetivo)
      .set({ status: "descartado", revisadoPor: usuario.id, revisadoEm: new Date() })
      .where(and(eq(relatoriosEfetivo.id, id.data), eq(relatoriosEfetivo.status, "a_confirmar")))
      .returning({ id: relatoriosEfetivo.id });

    if (atualizados.length === 0) {
      refresh();
      return erro("Este relatorio ja foi revisado (ou substituido por uma leitura nova).");
    }
  } catch (falha) {
    console.error("Falha ao descartar relatorio de efetivo", falha);
    return erro(FALHA_GENERICA);
  }

  return {
    status: "success",
    mensagem: "Relatorio descartado.",
    destino: await destinoDepoisDe(id.data),
    versao: Date.now(),
  };
}

/**
 * Devolve a fila um relatorio descartado por engano. So o descartado: o
 * confirmado ja virou lancamentos, que se corrigem na tela do dia.
 */
export async function reabrirRelatorio(
  _estadoAnterior: RevisaoState,
  formData: FormData,
): Promise<RevisaoState> {
  await exigirAcesso(AREA_EFETIVOS);

  const id = idRelatorioSchema.safeParse(String(formData.get("relatorioId") ?? ""));

  if (!id.success) {
    return erro("Relatorio invalido.");
  }

  try {
    const atualizados = await db
      .update(relatoriosEfetivo)
      .set({ status: "a_confirmar", revisadoPor: null, revisadoEm: null })
      .where(and(eq(relatoriosEfetivo.id, id.data), eq(relatoriosEfetivo.status, "descartado")))
      .returning({ id: relatoriosEfetivo.id });

    if (atualizados.length === 0) {
      return erro("So um relatorio descartado volta para a fila.");
    }
  } catch (falha) {
    console.error("Falha ao reabrir relatorio de efetivo", falha);
    return erro(FALHA_GENERICA);
  }

  refresh();

  return { status: "success", mensagem: "Relatorio de volta a fila.", versao: Date.now() };
}
