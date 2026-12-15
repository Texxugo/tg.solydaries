import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Estado vazio de lista: icone pequeno, uma frase, o motivo concreto e a acao.
 * Sem cartao e sem paragrafo explicando o conceito — quem chega aqui sabe o que
 * a tela e, e precisa saber por que ela esta vazia e o que fazer.
 */
export function EstadoVazio({
  icone: Icone,
  titulo,
  motivo,
  acao,
  className,
}: {
  icone: LucideIcon;
  titulo: string;
  motivo?: React.ReactNode;
  acao?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-1.5 px-6 py-16 text-center", className)}>
      <Icone className="text-icone mb-1 size-5" aria-hidden />
      <p className="font-medium">{titulo}</p>
      {motivo ? <p className="text-muted-foreground max-w-md">{motivo}</p> : null}
      {acao ? <div className="mt-2">{acao}</div> : null}
    </div>
  );
}
