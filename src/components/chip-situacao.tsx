import { cn } from "@/lib/utils";

/**
 * Situacao e gravidade: bolinha colorida **e** texto, nunca so a cor. `neutro`
 * e para marca sem juizo (Grade, Freelancer, Encerrada).
 */
export type TomDaSituacao = "destaque" | "ok" | "aviso" | "perigo" | "neutro";

const BOLINHA: Record<TomDaSituacao, string> = {
  destaque: "bg-primary",
  ok: "bg-ok",
  aviso: "bg-aviso",
  perigo: "bg-destructive",
  neutro: "bg-icone",
};

export function ChipSituacao({
  tom,
  children,
  className,
}: {
  tom: TomDaSituacao;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "bg-muted text-foreground inline-flex h-5 items-center gap-1.5 rounded-full px-2 text-xs whitespace-nowrap",
        className,
      )}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", BOLINHA[tom])} aria-hidden />
      {children}
    </span>
  );
}
