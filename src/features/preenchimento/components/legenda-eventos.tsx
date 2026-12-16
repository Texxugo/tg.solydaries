import { classesDaCor } from "@/features/eventos/cores";
import type { EventoDaGrade } from "@/features/eventos/types";
import { cn } from "@/lib/utils";

/**
 * A legenda das siglas aceitas na grade.
 *
 * So exibicao, dentro do popover "Legenda" da barra da grade. A lista e a mesma
 * de `listarEventosAtivos()` que da as siglas do painel do dia.
 */
export function LegendaEventos({ eventos }: { eventos: readonly EventoDaGrade[] }) {
  if (eventos.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nenhum evento cadastrado: a grade não vai reconhecer sigla nenhuma até que exista ao menos
        um em Eventos.
      </p>
    );
  }

  return (
    <ul className="flex flex-wrap gap-2">
      {eventos.map((evento) => (
        <li key={evento.id} className="flex items-center gap-1.5 text-sm">
          <span
            className={cn("rounded-sm px-1.5 py-0.5 font-mono text-xs", classesDaCor(evento.cor))}
          >
            {evento.codigo}
          </span>
          <span className="text-muted-foreground">{evento.rotulo}</span>
        </li>
      ))}
    </ul>
  );
}
