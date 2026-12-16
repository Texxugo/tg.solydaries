import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { exigirAcesso } from "@/features/auth/queries";
import {
  diaSeguinte,
  formatarPeriodo,
  hojeNoPortal,
  nomeDaCompetencia,
} from "@/features/competencias/periodo";
import { competenciaEmVigor } from "@/features/competencias/queries";
import { listarEscalasAtivas } from "@/features/escalas/queries";
import { listarEventosAtivos } from "@/features/eventos/queries";
import { listarEmpresas } from "@/features/funcionarios/queries";
import { FichaPosto } from "@/features/postos/components/ficha-posto";
import { obterGrupoDeContato, obterPosto } from "@/features/postos/queries";
import type { PeriodoDaPrevia } from "@/features/postos/types";
import { diasDoPeriodo } from "@/features/preenchimento/grade";

export const metadata: Metadata = {
  title: "Posto",
  description: "As funções do posto, o grupo de contato e o responsável.",
};

export default async function PostoPage({ params }: PageProps<"/postos/[id]">) {
  await exigirAcesso("postos");

  const { id } = await params;
  const posto = await obterPosto(id);

  if (!posto) {
    notFound();
  }

  const [empresas, eventos, grupo, vigor, escalas] = await Promise.all([
    listarEmpresas(),
    listarEventosAtivos(),
    obterGrupoDeContato(posto.id),
    competenciaEmVigor(),
    listarEscalasAtivas(),
  ]);

  return (
    <FichaPosto
      posto={posto}
      empresas={empresas}
      eventosDeTrabalho={eventos.filter((evento) => evento.natureza === "trabalho")}
      grupo={grupo}
      escalas={escalas}
      periodo={periodoDaPrevia(vigor?.competencia ?? null)}
    />
  );
}

/**
 * Os dias em que a faixa de cada funcao e desenhada: a competencia em vigor —
 * onde a grade usa o contrato, e cujo primeiro dia ancora a vigencia "desde
 * sempre" —, ou os proximos 30 dias quando nao ha competencia aberta.
 */
function periodoDaPrevia(
  competencia: { dataInicio: string; dataFim: string } | null,
): PeriodoDaPrevia {
  if (competencia) {
    return {
      dias: diasDoPeriodo(competencia.dataInicio, competencia.dataFim),
      primeiroDia: competencia.dataInicio,
      rotulo: `${nomeDaCompetencia(competencia.dataFim)} (${formatarPeriodo(competencia.dataInicio, competencia.dataFim)})`,
    };
  }

  const dias = [hojeNoPortal()];

  while (dias.length < 30) {
    dias.push(diaSeguinte(dias[dias.length - 1]));
  }

  return { dias, primeiroDia: dias[0], rotulo: "os próximos 30 dias (sem competência aberta)" };
}
