import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

/**
 * Rodape da lista: "1–50 de 312" e as setas. Os dois `href` vem da pagina,
 * que sabe carregar os filtros em cada link. Sem pagina vizinha, a seta fica
 * apagada e nao e link.
 */
export function Paginacao({
  pagina,
  porPagina,
  total,
  hrefAnterior,
  hrefSeguinte,
}: {
  pagina: number;
  porPagina: number;
  total: number;
  hrefAnterior: string;
  hrefSeguinte: string;
}) {
  if (total === 0) {
    return null;
  }

  const inicio = (pagina - 1) * porPagina + 1;
  const fim = Math.min(total, pagina * porPagina);
  const temAnterior = pagina > 1;
  const temSeguinte = fim < total;

  return (
    <nav
      aria-label="Paginação"
      className="text-muted-foreground flex h-9 shrink-0 items-center justify-end gap-2 border-t px-3 tabular-nums"
    >
      <span>
        {inicio}–{fim} de {total}
      </span>
      <Seta href={temAnterior ? hrefAnterior : null} rotulo="Página anterior">
        <ChevronLeft className="size-4" aria-hidden />
      </Seta>
      <Seta href={temSeguinte ? hrefSeguinte : null} rotulo="Próxima página">
        <ChevronRight className="size-4" aria-hidden />
      </Seta>
    </nav>
  );
}

function Seta({
  href,
  rotulo,
  children,
}: {
  href: string | null;
  rotulo: string;
  children: React.ReactNode;
}) {
  const classe = "grid size-6 place-items-center rounded-md";

  if (!href) {
    return (
      <span className={cn(classe, "text-icone/50")} aria-hidden>
        {children}
      </span>
    );
  }

  return (
    <Link href={href} className={cn(classe, "hover:bg-accent text-foreground")} aria-label={rotulo}>
      {children}
    </Link>
  );
}
