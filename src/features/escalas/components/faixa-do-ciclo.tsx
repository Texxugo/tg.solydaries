import { cn } from "@/lib/utils";

import type { Ciclo } from "../jornada";

/**
 * O ciclo em quadradinhos: cheio e trabalho, contorno e folga. Le o padrao de
 * relance — o 6x1 alternado fica visivelmente diferente do 6x1 classico, coisa
 * que o rotulo "14 dias" sozinho nao diz.
 */
export function FaixaDoCiclo({ ciclo, className }: { ciclo: Ciclo; className?: string }) {
  return (
    <span className={cn("inline-flex flex-wrap gap-0.5", className)} aria-hidden>
      {Array.from({ length: ciclo.diasCiclo }, (_, indice) => {
        const folga = ciclo.folgas.includes(indice + 1);

        return (
          <span
            key={indice}
            className={cn(
              "size-2 rounded-[2px]",
              folga ? "border-icone/60 border" : "bg-foreground/70",
            )}
          />
        );
      })}
    </span>
  );
}
