import { z } from "zod";

import { ehDataValida } from "@/features/competencias/periodo";
import { interpretarHora } from "@/features/efetivos/horario";

import type { CatalogoDaExtracao } from "./prompt";

/**
 * A resposta do Claude: o schema que vai no pedido (saida estruturada) e a
 * traducao dela para o que se grava.
 *
 * Modulo puro. O schema garante a **forma** da resposta; o que ele nao garante
 * — o numero que nao esta no catalogo, o horario "25:00", a data impossivel — e
 * conferido em `interpretarSaida()`, que troca o valor por `null` e diz o que
 * aconteceu num alerta. Nada e descartado em silencio.
 */

const numero = z.number().int().nullable();

const excecaoSchema = z.object({
  tipo: z.enum(["cobertura", "ft", "troca", "sem_cobertura"]),
  evento_id: numero,
  cobrindo: z.string().nullable(),
  texto_original: z.string(),
});

const registroSchema = z.object({
  local_texto: z.string(),
  local_id: numero,
  vaga: z.string().nullable(),
  funcionario_texto: z.string(),
  funcionario_id: numero,
  possivel_freelancer: z.boolean(),
  entrada: z.string().nullable(),
  saida: z.string().nullable(),
  escala: z.string().nullable(),
  excecao: excecaoSchema.nullable(),
  confianca: z.enum(["alta", "media", "baixa"]),
});

const liderancaSchema = z.object({
  papel: z.enum(["lider", "supervisor"]),
  nome: z.string(),
  funcionario_id: numero,
});

const relatorioSchema = z.object({
  mensagem: z.number().int(),
  posto_texto: z.string().nullable(),
  posto_id: numero,
  cidade: z.string().nullable(),
  data: z.string(),
  data_inferida: z.boolean(),
  periodo: z.enum(["diurno", "noturno"]).nullable(),
  registros: z.array(registroSchema),
  lideranca: z.array(liderancaSchema),
  alertas: z.array(z.string()),
});

export const saidaDaExtracaoSchema = z.object({ relatorios: z.array(relatorioSchema) });

export type SaidaDaExtracao = z.infer<typeof saidaDaExtracaoSchema>;

export type RegistroInterpretado = {
  ordem: number;
  localTexto: string | null;
  localId: string | null;
  vaga: string | null;
  funcionarioTexto: string;
  funcionarioId: string | null;
  freelancerId: string | null;
  possivelFreelancer: boolean;
  horaEntrada: string | null;
  horaSaida: string | null;
  escala: string | null;
  excecao: "cobertura" | "ft" | "troca" | "sem_cobertura" | null;
  excecaoTipoId: string | null;
  excecaoCobrindo: string | null;
  excecaoTextoOriginal: string | null;
  confianca: "alta" | "media" | "baixa";
};

export type RelatorioInterpretado = {
  ordem: number;
  mensagemId: string | null;
  postoTexto: string | null;
  postoId: string | null;
  cidade: string | null;
  data: string;
  dataInferida: boolean;
  periodo: "diurno" | "noturno" | null;
  lideranca: { papel: "lider" | "supervisor"; nome: string; pessoa: string | null }[];
  alertas: string[];
  registros: RegistroInterpretado[];
};

/** Texto vazio ou so espacos e ausencia, e nao um valor. */
function texto(valor: string | null | undefined) {
  const limpo = valor?.trim();
  return limpo ? limpo : null;
}

function porNumero<T extends { numero: number }>(itens: T[]) {
  return new Map(itens.map((item) => [item.numero, item]));
}

/**
 * A resposta conferida contra o catalogo da chamada.
 *
 * `mensagens` sao os ids das mensagens na ordem em que foram numeradas no
 * pedido (a MENSAGEM 1 e `mensagens[0]`), e `dia` e o DATA_RECEBIMENTO — que
 * vale quando a data devolvida nao e uma data.
 */
export function interpretarSaida(
  saida: SaidaDaExtracao,
  contexto: { catalogo: CatalogoDaExtracao; mensagens: string[]; dia: string },
): RelatorioInterpretado[] {
  const postos = porNumero(contexto.catalogo.postos);
  const locais = porNumero(contexto.catalogo.locais);
  const pessoas = porNumero(contexto.catalogo.pessoas);
  const tipos = porNumero(contexto.catalogo.tipos);

  return saida.relatorios.map((relatorio, indiceRelatorio) => {
    const alertas = relatorio.alertas.map((alerta) => alerta.trim()).filter(Boolean);

    const mensagemId = contexto.mensagens[relatorio.mensagem - 1] ?? null;

    if (!mensagemId) {
      alertas.push(`O relatorio citou a mensagem ${relatorio.mensagem}, que nao existe no dia.`);
    }

    let postoId: string | null = null;

    if (relatorio.posto_id !== null) {
      postoId = postos.get(relatorio.posto_id)?.id ?? null;

      if (!postoId) {
        alertas.push(`Posto ${relatorio.posto_id} fora do cadastro; posto nao identificado.`);
      }
    }

    let data = relatorio.data.trim();
    let dataInferida = relatorio.data_inferida;

    if (!ehDataValida(data)) {
      alertas.push(`Data "${relatorio.data}" nao reconhecida; usada a data de recebimento.`);
      data = contexto.dia;
      dataInferida = true;
    }

    const lideranca = relatorio.lideranca.map((lider) => {
      const pessoa = lider.funcionario_id === null ? null : pessoas.get(lider.funcionario_id);

      return { papel: lider.papel, nome: lider.nome.trim(), pessoa: pessoa?.pessoa ?? null };
    });

    const registros = relatorio.registros.map((registro, indiceRegistro): RegistroInterpretado => {
      const nome = registro.funcionario_texto.trim() || "(sem nome)";

      let localId: string | null = null;

      if (registro.local_id !== null) {
        localId = locais.get(registro.local_id)?.id ?? null;

        if (!localId) {
          alertas.push(`${nome}: local ${registro.local_id} fora do cadastro.`);
        }
      }

      let funcionarioId: string | null = null;
      let freelancerId: string | null = null;
      let possivelFreelancer = registro.possivel_freelancer;

      if (registro.funcionario_id !== null) {
        const pessoa = pessoas.get(registro.funcionario_id);

        if (!pessoa) {
          alertas.push(`${nome}: pessoa ${registro.funcionario_id} fora do cadastro.`);
          possivelFreelancer = true;
        } else if (pessoa.pessoa.startsWith("l:")) {
          freelancerId = pessoa.pessoa.slice(2);
          possivelFreelancer = false;
        } else {
          funcionarioId = pessoa.pessoa.slice(2);
          possivelFreelancer = false;
        }
      }

      const horario = (valor: string | null, campo: "entrada" | "saida") => {
        const bruto = texto(valor);

        if (!bruto) {
          return null;
        }

        const hora = interpretarHora(bruto);

        if (!hora) {
          alertas.push(`${nome}: horario de ${campo} "${bruto}" nao reconhecido.`);
        }

        return hora;
      };

      const horaEntrada = horario(registro.entrada, "entrada");
      const horaSaida = horario(registro.saida, "saida");

      if (horaEntrada && horaSaida && horaEntrada === horaSaida) {
        alertas.push(`${nome}: entrada e saida iguais (${horaEntrada}).`);
      }

      const excecao = registro.excecao;
      let excecaoTipoId: string | null = null;

      if (excecao && excecao.evento_id !== null) {
        excecaoTipoId = tipos.get(excecao.evento_id)?.id ?? null;

        if (!excecaoTipoId) {
          alertas.push(`${nome}: tipo de excecao ${excecao.evento_id} fora do cadastro.`);
        }
      }

      return {
        ordem: indiceRegistro + 1,
        localTexto: texto(registro.local_texto),
        localId,
        vaga: texto(registro.vaga),
        funcionarioTexto: nome,
        funcionarioId,
        freelancerId,
        possivelFreelancer,
        horaEntrada,
        horaSaida,
        escala: texto(registro.escala)?.toLowerCase() ?? null,
        excecao: excecao?.tipo ?? null,
        excecaoTipoId,
        excecaoCobrindo: excecao ? texto(excecao.cobrindo) : null,
        excecaoTextoOriginal: excecao ? texto(excecao.texto_original) : null,
        confianca: registro.confianca,
      };
    });

    return {
      ordem: indiceRelatorio + 1,
      mensagemId,
      postoTexto: texto(relatorio.posto_texto),
      postoId,
      cidade: texto(relatorio.cidade),
      data,
      dataInferida,
      periodo: relatorio.periodo,
      lideranca,
      alertas,
      registros,
    };
  });
}
