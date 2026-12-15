import { History } from "lucide-react";

import { formatarPeriodo, nomeDaCompetencia } from "@/features/competencias/periodo";
import type { CompetenciaEmVigor } from "@/features/competencias/types";

import { EncerrarConsultaForm } from "./encerrar-consulta-form";

/**
 * Faixa fixa no topo enquanto se trabalha numa competencia encerrada. O portal
 * inteiro esta em outro periodo — o que se grava vai para ele —, entao o aviso
 * e a saida precisam estar sempre a mao, em qualquer tela.
 */
export function FaixaConsulta({ vigor }: { vigor: CompetenciaEmVigor }) {
  const { competencia } = vigor;

  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-amber-300/60 bg-amber-50 px-4 py-1.5 text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200">
      <History className="size-4 shrink-0" aria-hidden />
      <span className="flex-1">
        Trabalhando em{" "}
        <strong className="font-semibold">{nomeDaCompetencia(competencia.dataFim)}</strong> (
        {formatarPeriodo(competencia.dataInicio, competencia.dataFim)}). O que for lançado agora
        entra nesta competência.
      </span>
      <EncerrarConsultaForm competenciaId={competencia.id} />
    </div>
  );
}
