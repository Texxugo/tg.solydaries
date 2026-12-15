"use client";

import { ListFilter } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export type OpcaoDeFiltro = { rotulo: string; href: string; ativa?: boolean };
export type GrupoDeFiltro = { rotulo: string; opcoes: OpcaoDeFiltro[] };

/**
 * O "+ Filtro" da faixa: cada grupo e um campo, cada opcao um link para a
 * lista com aquele filtro. Os `href` vem prontos da pagina.
 */
export function MenuDeFiltro({ grupos }: { grupos: GrupoDeFiltro[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="text-muted-foreground">
          <ListFilter aria-hidden />
          Filtro
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-44">
        {grupos.map((grupo, posicao) => (
          <DropdownMenuGroup key={grupo.rotulo}>
            {posicao > 0 ? <DropdownMenuSeparator /> : null}
            <DropdownMenuLabel className="text-muted-foreground text-xs font-normal">
              {grupo.rotulo}
            </DropdownMenuLabel>
            {grupo.opcoes.map((opcao) => (
              <DropdownMenuItem key={opcao.href} asChild>
                <Link href={opcao.href} replace scroll={false}>
                  <span className="flex-1">{opcao.rotulo}</span>
                  {opcao.ativa ? <span className="bg-primary size-1.5 rounded-full" /> : null}
                </Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
