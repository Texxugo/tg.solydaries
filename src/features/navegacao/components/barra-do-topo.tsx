"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ENCAIXE_ACOES, ENCAIXE_TITULO } from "@/components/barra-da-pagina";
import { SidebarTrigger } from "@/components/ui/sidebar";

import { caminhoDaRota } from "../itens";

/**
 * A barra do topo, dentro do painel (44px): o caminho da tela a esquerda, a
 * competencia e as acoes da pagina a direita.
 *
 * O caminho sai da URL pelo mesmo catalogo do menu (`caminhoDaRota`), e a
 * pagina acrescenta o que so ela sabe pelos encaixes (`BarraDaPagina`).
 */
export function BarraDoTopo({ competencia }: { competencia: React.ReactNode }) {
  const pathname = usePathname();
  const caminho = caminhoDaRota(pathname);

  return (
    <header className="flex h-11 shrink-0 items-center gap-2 border-b px-3">
      <SidebarTrigger className="text-icone -ml-0.5 size-6" />

      <nav aria-label="Caminho" className="flex min-w-0 flex-1 items-center gap-1.5">
        {caminho ? (
          <>
            {caminho.grupo ? (
              <>
                <span className="text-muted-foreground shrink-0">{caminho.grupo}</span>
                <span className="text-icone" aria-hidden>
                  ›
                </span>
              </>
            ) : null}
            <Link
              href={caminho.item.href}
              className="shrink-0 font-medium hover:underline hover:underline-offset-4"
            >
              {caminho.item.rotulo}
            </Link>
          </>
        ) : (
          <span className="font-medium">Início</span>
        )}
        <span id={ENCAIXE_TITULO} className="flex min-w-0 items-center gap-1.5" />
      </nav>

      <div className="flex shrink-0 items-center gap-2">
        {competencia}
        <div id={ENCAIXE_ACOES} className="flex items-center gap-1.5 empty:hidden" />
      </div>
    </header>
  );
}
