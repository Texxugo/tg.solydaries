import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db";
import {
  efetivoTipos,
  freelancers,
  funcionarios,
  locais,
  postos,
  type EfetivoComportamento,
} from "@/db/schema";
import { valorDoColaborador, type ColaboradorEscolhido } from "@/features/extras/colaborador";

import { descreverTurno, ehConflito, type Turno } from "./conflitos";
import { listarTurnosAoRedor } from "./queries";

/**
 * As conferencias do lancamento de efetivo, compartilhadas pelas actions que
 * gravam em `efetivos`: o lancamento um a um, o rascunho de D-2 e a confirmacao
 * do relatorio extraido do WhatsApp.
 *
 * Fora de `actions.ts` porque la toda funcao exportada vira endpoint POST
 * publico; aqui elas sao so do servidor.
 */

/**
 * Pessoa ativa, ou a mesma que a linha ja tinha (desativada depois de lancada).
 * Mesma folga da edicao de extras e movimentacoes: corrigir o horario de um
 * lancamento antigo nao pode esbarrar num cadastro que nada tem a ver com a
 * correcao. Trocar por outra continua exigindo cadastro ativo.
 */
export async function pessoaValida(pessoa: ColaboradorEscolhido, mesmaDeAntes: boolean) {
  const tabela = pessoa.tipo === "funcionario" ? funcionarios : freelancers;

  const [encontrada] = await db
    .select({ id: tabela.id })
    .from(tabela)
    .where(
      mesmaDeAntes
        ? eq(tabela.id, pessoa.id)
        : and(eq(tabela.id, pessoa.id), eq(tabela.ativo, true)),
    );

  return Boolean(encontrada);
}

/**
 * Quais pessoas e locais de um lote estao ativos — uma consulta por tabela, e
 * nao duas por linha. E a conferencia do rascunho de D-2 e da confirmacao do
 * relatorio extraido, que gravam muitas linhas de uma vez e nunca editam.
 */
export async function ativosDoLote(
  itens: readonly { pessoa: ColaboradorEscolhido; localId: string }[],
) {
  const idsDe = (tipo: ColaboradorEscolhido["tipo"]) => [
    ...new Set(itens.flatMap(({ pessoa }) => (pessoa.tipo === tipo ? [pessoa.id] : []))),
  ];
  const idsFuncionarios = idsDe("funcionario");
  const idsFreelancers = idsDe("freelancer");
  const idsLocais = [...new Set(itens.map((item) => item.localId))];

  const [funcionariosAtivos, freelancersAtivos, locaisAtivos] = await Promise.all([
    idsFuncionarios.length
      ? db
          .select({ id: funcionarios.id })
          .from(funcionarios)
          .where(and(inArray(funcionarios.id, idsFuncionarios), eq(funcionarios.ativo, true)))
      : [],
    idsFreelancers.length
      ? db
          .select({ id: freelancers.id })
          .from(freelancers)
          .where(and(inArray(freelancers.id, idsFreelancers), eq(freelancers.ativo, true)))
      : [],
    idsLocais.length
      ? db
          .select({ id: locais.id })
          .from(locais)
          .where(and(inArray(locais.id, idsLocais), eq(locais.ativo, true)))
      : [],
  ]);

  const pessoas = new Set([
    ...funcionariosAtivos.map(({ id }) => valorDoColaborador({ tipo: "funcionario", id })),
    ...freelancersAtivos.map(({ id }) => valorDoColaborador({ tipo: "freelancer", id })),
  ]);
  const locaisOk = new Set(locaisAtivos.map(({ id }) => id));

  return {
    pessoaAtiva: (pessoa: ColaboradorEscolhido) => pessoas.has(valorDoColaborador(pessoa)),
    localAtivo: (id: string) => locaisOk.has(id),
  };
}

/** Mesma folga de `pessoaValida()`, para o posto e o local. */
export async function cadastroValido(
  tabela: typeof postos | typeof locais,
  id: string,
  mesmoDeAntes: boolean,
) {
  const [encontrado] = await db
    .select({ id: tabela.id })
    .from(tabela)
    .where(mesmoDeAntes ? eq(tabela.id, id) : and(eq(tabela.id, id), eq(tabela.ativo, true)));

  return Boolean(encontrado);
}

/** O tipo de excecao ativo, ou o mesmo que a linha ja tinha. */
export async function tipoValido(tipoId: string, mesmoDeAntes: boolean) {
  const [tipo] = await db
    .select({ comportamento: efetivoTipos.comportamento })
    .from(efetivoTipos)
    .where(
      mesmoDeAntes
        ? eq(efetivoTipos.id, tipoId)
        : and(eq(efetivoTipos.id, tipoId), eq(efetivoTipos.ativo, true)),
    );

  return tipo ?? null;
}

/**
 * Os conflitos de horario dos turnos que se quer gravar contra o que ja esta
 * lancado (D-1 a D+1, por causa do turno que vira o dia). `excetoId` e a linha
 * em edicao: ela nao conflita com a versao anterior dela mesma.
 */
export async function conflitosDosTurnos(data: string, novos: Turno[], excetoId?: string) {
  const ids = (prefixo: string) =>
    novos.flatMap((turno) => (turno.pessoa.startsWith(prefixo) ? [turno.pessoa.slice(2)] : []));

  const existentes = (
    await listarTurnosAoRedor(data, { funcionarios: ids("f:"), freelancers: ids("l:") })
  ).filter((turno) => turno.lancamentoId !== excetoId);

  return novos.flatMap((novo) =>
    existentes
      .filter((existente) => ehConflito(novo, existente))
      .map(
        (existente) =>
          `${existente.nome} — ${descreverTurno(existente)}` +
          (novo.presente ? "" : ", mas aqui consta como falta"),
      ),
  );
}

/** A excecao como chega do formulario, ja lida pelo Zod. */
export type ExcecaoPedida = {
  tipoId: string | null;
  contraparte: ColaboradorEscolhido | null;
  postoOrigemId: string | null;
  observacao: string | null;
};

/** A excecao pronta para as colunas de `efetivos`. */
export type DetalheDaExcecao = {
  tipoId: string | null;
  contraparteFuncionarioId: string | null;
  contraparteFreelancerId: string | null;
  postoOrigemId: string | null;
  observacao: string | null;
};

export const SEM_EXCECAO: DetalheDaExcecao = {
  tipoId: null,
  contraparteFuncionarioId: null,
  contraparteFreelancerId: null,
  postoOrigemId: null,
  observacao: null,
};

/**
 * O que a excecao pede, conferido pelo **comportamento** do tipo lido do banco
 * — e nao por um campo do formulario, que e POST publico:
 * - cobertura: quem faltou (obrigatorio, e nao a propria pessoa);
 * - troca: com quem trocou **ou** de qual posto veio (ao menos um);
 * - falta sem cobertura e simples: nada alem do tipo e da observacao.
 *
 * O que o tipo nao aceita e descartado, mesmo que chegue no POST. `anterior` e
 * o que a linha em edicao ja tinha: vale mesmo desativado.
 */
export async function conferirExcecao(
  pedida: ExcecaoPedida,
  contexto: {
    pessoaId: string;
    postoId: string;
    anterior?: { tipoId: string | null; contraparte: string | null; postoOrigemId: string | null };
  },
): Promise<
  | { ok: true; detalhe: DetalheDaExcecao; comportamento: EfetivoComportamento }
  | { ok: false; campo: "tipoId" | "contraparte" | "postoOrigemId"; mensagem: string }
> {
  const { tipoId, contraparte, postoOrigemId, observacao } = pedida;
  const { anterior } = contexto;

  if (!tipoId) {
    return { ok: false, campo: "tipoId", mensagem: "Escolha o tipo de excecao" };
  }

  const tipo = await tipoValido(tipoId, anterior?.tipoId === tipoId);

  if (!tipo) {
    return { ok: false, campo: "tipoId", mensagem: "Tipo de excecao nao encontrado ou inativo" };
  }

  const pedeContraparte = tipo.comportamento === "cobertura";
  const aceitaContraparte = pedeContraparte || tipo.comportamento === "troca";
  const aceitaOrigem = tipo.comportamento === "troca";
  const outra = aceitaContraparte ? contraparte : null;
  const origem = aceitaOrigem ? postoOrigemId : null;

  if (pedeContraparte && !outra) {
    return { ok: false, campo: "contraparte", mensagem: "Informe quem faltou" };
  }

  if (tipo.comportamento === "troca" && !outra && !origem) {
    return {
      ok: false,
      campo: "contraparte",
      mensagem: "Informe com quem trocou ou de qual posto veio",
    };
  }

  if (outra && outra.id === contexto.pessoaId) {
    return {
      ok: false,
      campo: "contraparte",
      mensagem: pedeContraparte
        ? "Quem faltou nao pode ser quem esta cobrindo"
        : "A pessoa nao pode trocar com ela mesma",
    };
  }

  if (origem && origem === contexto.postoId) {
    return { ok: false, campo: "postoOrigemId", mensagem: "O posto de origem e este mesmo posto" };
  }

  const [contraparteOk, origemOk] = await Promise.all([
    outra ? pessoaValida(outra, anterior?.contraparte === outra.id) : true,
    origem ? cadastroValido(postos, origem, anterior?.postoOrigemId === origem) : true,
  ]);

  if (!contraparteOk) {
    return { ok: false, campo: "contraparte", mensagem: "Pessoa nao encontrada ou inativa" };
  }

  if (!origemOk) {
    return { ok: false, campo: "postoOrigemId", mensagem: "Posto nao encontrado ou inativo" };
  }

  return {
    ok: true,
    comportamento: tipo.comportamento,
    detalhe: {
      tipoId,
      contraparteFuncionarioId: outra?.tipo === "funcionario" ? outra.id : null,
      contraparteFreelancerId: outra?.tipo === "freelancer" ? outra.id : null,
      postoOrigemId: origem,
      observacao,
    },
  };
}

/**
 * Os turnos que um lancamento ocupa, para a conferencia de conflito: o da
 * pessoa (ausente, na falta sem cobertura) e, na cobertura, o turno ausente de
 * quem faltou. A contraparte da troca nao vira turno — o que ela fez naquele
 * horario e incerto.
 */
export function turnosDoLancamento(lancamento: {
  lancamentoId: string;
  data: string;
  postoId: string;
  pessoa: ColaboradorEscolhido;
  entrada: string;
  saida: string;
  comportamento: EfetivoComportamento | null;
  detalhe: DetalheDaExcecao;
  nome?: string;
}): Turno[] {
  const base = {
    lancamentoId: lancamento.lancamentoId,
    data: lancamento.data,
    entrada: lancamento.entrada,
    saida: lancamento.saida,
    postoId: lancamento.postoId,
    posto: "",
    local: "",
  };
  const turnos: Turno[] = [
    {
      ...base,
      pessoa: valorDoColaborador(lancamento.pessoa),
      nome: lancamento.nome ?? "",
      presente: lancamento.comportamento !== "falta_sem_cobertura",
    },
  ];
  const { contraparteFuncionarioId, contraparteFreelancerId } = lancamento.detalhe;
  const faltou = contraparteFuncionarioId
    ? `f:${contraparteFuncionarioId}`
    : contraparteFreelancerId
      ? `l:${contraparteFreelancerId}`
      : null;

  if (lancamento.comportamento === "cobertura" && faltou) {
    turnos.push({ ...base, pessoa: faltou, nome: "", presente: false });
  }

  return turnos;
}
