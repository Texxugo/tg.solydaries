"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { db } from "@/db";
import { escalaExcecoes, escalaFolgas, escalas } from "@/db/schema";
import { exigirAcesso } from "@/features/auth/queries";
import { ehViolacaoDeUnicidade } from "@/lib/postgres";

import { diasTrabalhadosDoCiclo, mesmaJornada, type JornadaDoDia } from "./jornada";
import { jornadaDoDiaSchema, salvarEscalaSchema, situacaoDaEscalaSchema } from "./schema";
import { ROTA_ESCALAS, type SalvarEscalaState, type SituacaoState } from "./types";

/**
 * Escritas do modulo de escalas.
 *
 * Server Actions sao endpoints POST publicos: cada uma revalida a entrada com
 * Zod e refaz a checagem de acesso — o formulario nao autoriza nada.
 *
 * Este arquivo so pode exportar funcoes async (regra do "use server"); tipos e
 * constantes da feature ficam em `types.ts`.
 */

const AREA = "escalas" as const;

const FALHA_GENERICA = "Não foi possível concluir a operação. Tente novamente.";
const NOME_EM_USO = "Já existe uma escala com este nome";
const CONFIRA = "Confira os campos destacados.";

/**
 * Cadastra ou atualiza a escala inteira num envio so: dados, jornada padrao,
 * ciclo e os dias que fogem do padrao, numa transacao.
 *
 * O formulario manda **todos** os dias trabalhados (`dia-N-*`), cada um com a
 * jornada inteira; quem decide o que e excecao e esta action, comparando com
 * o padrao (`mesmaJornada()`). Dia igual ao padrao nao vira linha, e devolver
 * o dia ao padrao apaga o ajuste. Quais dias sao de trabalho sai do ciclo
 * validado, e nao de campo postado: dia de folga nunca ganha horario, e
 * encurtar o ciclo leva junto as excecoes que sobraram.
 */
export async function salvarEscala(
  _estadoAnterior: SalvarEscalaState,
  formData: FormData,
): Promise<SalvarEscalaState> {
  await exigirAcesso(AREA);

  const texto = (nome: string) => String(formData.get(nome) ?? "");
  const escalaIdPostado = texto("escalaId");

  const resultado = salvarEscalaSchema.safeParse({
    escalaId: escalaIdPostado || undefined,
    nome: texto("nome"),
    descricao: texto("descricao"),
    entrada: texto("entrada"),
    saida: texto("saida"),
    diasCiclo: texto("diasCiclo"),
    // Os quadradinhos de folga chegam um campo por dia.
    folgas: formData.getAll("folgas").map(Number),
    intrajornadaMinutos: texto("intrajornadaMinutos"),
    marcacoesEsperadas: texto("marcacoesEsperadas"),
    horasExtrasMinutos: texto("horasExtrasMinutos"),
  });

  if (!resultado.success) {
    return {
      status: "error",
      mensagem: CONFIRA,
      erros: z.flattenError(resultado.error).fieldErrors,
    };
  }

  const { escalaId, folgas, ...escala } = resultado.data;
  const padrao: JornadaDoDia = {
    entrada: escala.entrada,
    saida: escala.saida,
    intrajornadaMinutos: escala.intrajornadaMinutos,
    marcacoesEsperadas: escala.marcacoesEsperadas,
    horasExtrasMinutos: escala.horasExtrasMinutos,
  };

  const errosDosDias: NonNullable<SalvarEscalaState["errosDosDias"]> = {};
  const excecoes: (JornadaDoDia & { diaCiclo: number })[] = [];

  for (const diaCiclo of diasTrabalhadosDoCiclo({ diasCiclo: escala.diasCiclo, folgas })) {
    // Dia sem campos (formulario antigo, post na mao) segue o padrao.
    if (!formData.has(`dia-${diaCiclo}-entrada`)) {
      continue;
    }

    const campo = (nome: string) => String(formData.get(`dia-${diaCiclo}-${nome}`) ?? "");
    const dia = jornadaDoDiaSchema.safeParse({
      entrada: campo("entrada"),
      saida: campo("saida"),
      intrajornadaMinutos: campo("intrajornadaMinutos"),
      marcacoesEsperadas: campo("marcacoesEsperadas"),
      horasExtrasMinutos: campo("horasExtrasMinutos"),
    });

    if (!dia.success) {
      errosDosDias[diaCiclo] = z.flattenError(dia.error).fieldErrors;
      continue;
    }

    if (!mesmaJornada(dia.data, padrao)) {
      excecoes.push({ diaCiclo, ...dia.data });
    }
  }

  if (Object.keys(errosDosDias).length > 0) {
    return { status: "error", mensagem: "Confira os dias destacados no ciclo.", errosDosDias };
  }

  let id = escalaId;

  try {
    const encontrada = await db.transaction(async (tx) => {
      if (id) {
        const linhas = await tx
          .update(escalas)
          .set(escala)
          .where(eq(escalas.id, id))
          .returning({ id: escalas.id });

        if (linhas.length === 0) {
          return false;
        }
      } else {
        const [criada] = await tx.insert(escalas).values(escala).returning({ id: escalas.id });
        id = criada.id;
      }

      const escalaId = id;

      // Folgas e excecoes substituidas em bloco: o que sumiu da lista voltou
      // ao padrao, e nao ha estado intermediario visivel.
      await tx.delete(escalaFolgas).where(eq(escalaFolgas.escalaId, escalaId));

      if (folgas.length > 0) {
        await tx.insert(escalaFolgas).values(folgas.map((diaCiclo) => ({ escalaId, diaCiclo })));
      }

      await tx.delete(escalaExcecoes).where(eq(escalaExcecoes.escalaId, escalaId));

      if (excecoes.length > 0) {
        await tx
          .insert(escalaExcecoes)
          .values(excecoes.map((excecao) => ({ escalaId, ...excecao })));
      }

      return true;
    });

    if (!encontrada) {
      return { status: "error", mensagem: "Escala não encontrada." };
    }
  } catch (erro) {
    // O nome e unico por indice (`lower(nome)`), e nao por consulta previa:
    // duas requisicoes simultaneas passariam pelo "ja existe?" das duas vezes.
    if (ehViolacaoDeUnicidade(erro)) {
      return { status: "error", mensagem: CONFIRA, erros: { nome: [NOME_EM_USO] } };
    }

    console.error("Falha ao salvar escala", erro);
    return { status: "error", mensagem: FALHA_GENERICA };
  }

  // Escala nova: a tela passa a ser a da escala criada.
  if (!escalaId) {
    redirect(`${ROTA_ESCALAS}/${id}`);
  }

  refresh();

  return { status: "success", mensagem: "Escala salva." };
}

/**
 * Desativa ou reativa. Escala nao e apagada: ela explica jornadas ja
 * interpretadas. Quem ja a tem continua com ela; inativa, ela so deixa de ser
 * oferecida em atribuicao nova.
 */
export async function definirSituacaoEscala(
  _estadoAnterior: SituacaoState,
  formData: FormData,
): Promise<SituacaoState> {
  await exigirAcesso(AREA);

  const resultado = situacaoDaEscalaSchema.safeParse({
    escalaId: formData.get("escalaId"),
    ativa: formData.get("ativa"),
  });

  if (!resultado.success) {
    return { status: "error", mensagem: "Escala inválida." };
  }

  const { escalaId, ativa } = resultado.data;

  try {
    const linhas = await db
      .update(escalas)
      .set({ ativa })
      .where(eq(escalas.id, escalaId))
      .returning({ id: escalas.id });

    if (linhas.length === 0) {
      return { status: "error", mensagem: "Escala não encontrada." };
    }
  } catch (erro) {
    console.error("Falha ao mudar a situacao da escala", erro);
    return { status: "error", mensagem: FALHA_GENERICA };
  }

  refresh();

  return { status: "success", mensagem: ativa ? "Escala reativada." : "Escala desativada." };
}
