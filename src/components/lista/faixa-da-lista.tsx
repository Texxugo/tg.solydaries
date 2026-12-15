import { cn } from "@/lib/utils";

/**
 * A faixa acima da tabela: busca e chips a esquerda, totais e avisos a
 * direita. Altura fixa, para a tabela comecar sempre no mesmo lugar.
 */
export function FaixaDaLista({
  children,
  direita,
  className,
}: {
  children: React.ReactNode;
  direita?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-h-11 shrink-0 items-center gap-2 border-b px-3 py-2", className)}>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
      {direita ? (
        <div className="text-muted-foreground flex shrink-0 items-center gap-3 tabular-nums">
          {direita}
        </div>
      ) : null}
    </div>
  );
}

/**
 * A tabela que ocupa a altura do painel: so as linhas rolam, e o cabecalho
 * fica. Use com `<Table containerClassName={ROLAGEM_DA_TABELA}>` e
 * `<TableHeader className={CABECALHO_FIXO}>`.
 */
export const ROLAGEM_DA_TABELA = "min-h-0 flex-1 overflow-auto";
export const CABECALHO_FIXO =
  "bg-background sticky top-0 z-10 shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0";
