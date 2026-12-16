import { History } from "lucide-react";

import { FUSO_DO_PORTAL, nomeDaCompetencia } from "@/features/competencias/periodo";
import { competenciaAberta } from "@/features/competencias/queries";
import type { CompetenciaEmVigor } from "@/features/competencias/types";

import { EncerrarConsultaForm } from "./encerrar-consulta-form";

const formatador = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: FUSO_DO_PORTAL,
});

/**
 * Faixa abaixo da barra do topo enquanto uma competencia encerrada esta em
 * vigor para este usuario. O portal inteiro esta em outro periodo — o que se
 * grava vai para ele —, entao o aviso e a volta precisam estar em toda tela.
 */
export async function FaixaConsulta({ vigor }: { vigor: CompetenciaEmVigor }) {
  const { competencia } = vigor;
  const aberta = await competenciaAberta();

  return (
    <div className="border-aviso/30 bg-aviso/10 text-foreground flex shrink-0 items-center gap-2 border-b px-4 py-1">
      <History className="text-aviso size-4 shrink-0" aria-hidden />
      <span className="flex-1">
        Trabalhando em{" "}
        <strong className="font-semibold">{nomeDaCompetencia(competencia.dataFim)}</strong>
        {competencia.encerradaEm ? (
          <span className="text-muted-foreground">
            , encerrada em {formatador.format(competencia.encerradaEm)}
          </span>
        ) : null}
        . O que for lançado agora entra nela.
      </span>
      <EncerrarConsultaForm
        competenciaId={competencia.id}
        rotulo={aberta ? `Voltar para ${nomeDaCompetencia(aberta.dataFim)}` : "Voltar"}
      />
    </div>
  );
}
