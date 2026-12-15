"use client";

import { MoreHorizontal } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * O "⋯" de uma mensagem: o texto original (quando foi editada) e o payload da
 * Z-API, abertos ali mesmo, abaixo do cabecalho da mensagem. Ficam fora da
 * leitura comum — so se olha quando a extracao entendeu algo estranho.
 */
export function DetalhesDaMensagem({
  messageId,
  textoOriginal,
  payload,
}: {
  messageId: string;
  /** `null` quando a mensagem nao foi editada. */
  textoOriginal: string | null;
  payload: string;
}) {
  const [aberto, setAberto] = useState<"original" | "payload" | null>(null);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground ml-auto"
            aria-label="Detalhes da mensagem"
          >
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {textoOriginal !== null ? (
            <DropdownMenuItem onSelect={() => setAberto("original")}>
              Ver o texto original
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => setAberto("payload")}>
            Ver o payload da Z-API
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {aberto ? (
        <div className="basis-full space-y-1">
          <div className="text-muted-foreground flex items-center justify-between text-xs">
            <span>
              {aberto === "original" ? "Texto antes da edição" : `Payload · ${messageId}`}
            </span>
            <button type="button" className="hover:text-foreground" onClick={() => setAberto(null)}>
              Fechar
            </button>
          </div>
          <pre className="bg-muted/50 max-h-80 overflow-auto rounded-md border p-3 text-xs whitespace-pre-wrap">
            {aberto === "original" ? textoOriginal : payload}
          </pre>
        </div>
      ) : null}
    </>
  );
}
