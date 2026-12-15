import Link from "next/link";

import { nomeDaCompetencia } from "@/features/competencias/periodo";
import type { CompetenciaEmVigor } from "@/features/competencias/types";
import { cn } from "@/lib/utils";

/**
 * Diz, em toda tela do portal, de que competencia sao os dados exibidos. Sem
 * isso a mesma tela mostra conteudos diferentes conforme o periodo, e nada na
 * pagina explica por que. Clicar leva a tela das competencias, onde se troca
 * a que esta em vigor.
 */
export function IndicadorCompetencia({ vigor }: { vigor: CompetenciaEmVigor | null }) {
  if (!vigor) {
    return (
      <Link
        href="/competencias"
        className="text-destructive hover:bg-accent flex h-7 items-center gap-1.5 rounded-md px-2"
      >
        <span className="bg-destructive size-1.5 rounded-full" aria-hidden />
        Nenhuma competência aberta
      </Link>
    );
  }

  const { competencia, temporaria } = vigor;

  return (
    <Link
      href="/competencias"
      title={temporaria ? "Consultando uma competência encerrada" : "Competência em vigor"}
      className="hover:bg-accent flex h-7 items-center gap-1.5 rounded-md px-2"
    >
      <span
        className={cn("size-1.5 rounded-full", temporaria ? "bg-aviso" : "bg-primary")}
        aria-hidden
      />
      {temporaria ? <span className="text-aviso">Consultando</span> : null}
      <span className="font-medium">{nomeDaCompetencia(competencia.dataFim)}</span>
      <span className="text-muted-foreground tabular-nums">
        {diaEMes(competencia.dataInicio)} – {diaEMes(competencia.dataFim)}
      </span>
    </Link>
  );
}

/** "2026-11-21" -> "21/11". Sem `Date`: a data trafega como texto. */
function diaEMes(data: string) {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}
