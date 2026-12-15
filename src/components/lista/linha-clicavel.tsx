"use client";

import { useRouter } from "next/navigation";

import { TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/**
 * Linha de tabela que abre o registro no clique. O teclado continua chegando
 * pelo link da primeira celula (que a pagina desenha); o clique na linha so
 * poupa mirar nele. Clique em botao, link ou campo dentro da linha fica com
 * quem foi clicado.
 */
export function LinhaClicavel({
  href,
  marcada,
  className,
  children,
}: {
  href: string;
  marcada?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();

  return (
    <TableRow
      data-state={marcada ? "selected" : undefined}
      onClick={(evento) => {
        const alvo = evento.target as HTMLElement;

        if (alvo.closest("a, button, input, select, textarea, label, [role=menuitem]")) {
          return;
        }

        if (evento.ctrlKey || evento.metaKey) {
          window.open(href, "_blank");
          return;
        }

        router.push(href);
      }}
      className={cn("cursor-pointer", className)}
    >
      {children}
    </TableRow>
  );
}
