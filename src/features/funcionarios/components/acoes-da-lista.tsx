"use client";

import { MoreHorizontal, UserRoundPlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROTA_FUNCIONARIOS } from "@/features/funcionarios/types";

import { ImportarFuncionarios } from "./importar-funcionarios";

/**
 * As acoes da barra na lista: "Novo funcionario" e o "⋯" com a importacao do
 * relatorio da folha — gesto mensal, que nao precisa de botao proprio.
 */
export function AcoesDaLista() {
  const [importando, setImportando] = useState(false);

  return (
    <>
      <Button asChild size="sm">
        <Link href={`${ROTA_FUNCIONARIOS}/novo`}>
          <UserRoundPlus aria-hidden />
          Novo funcionário
        </Link>
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Mais ações">
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setImportando(true)}>
            Importar relatório da folha…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <ImportarFuncionarios aberto={importando} aoMudar={setImportando} />
    </>
  );
}
