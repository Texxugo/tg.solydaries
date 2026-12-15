"use client";

import { LoaderCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * A confirmacao unica do portal para o que nao se desfaz: a pergunta, a
 * consequencia em uma frase e o botao com o verbo. Fica aberta ate a resposta
 * voltar (`pendente`), para o envio nao ser cortado no meio.
 */
export function Confirmacao({
  aberta,
  aoMudar,
  pergunta,
  consequencia,
  verbo,
  perigo = true,
  pendente = false,
  aoConfirmar,
}: {
  aberta: boolean;
  aoMudar: (aberta: boolean) => void;
  pergunta: string;
  consequencia: React.ReactNode;
  verbo: string;
  perigo?: boolean;
  pendente?: boolean;
  aoConfirmar: () => void;
}) {
  return (
    <Dialog open={aberta} onOpenChange={(valor) => (pendente ? null : aoMudar(valor))}>
      <DialogContent className="max-w-sm" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{pergunta}</DialogTitle>
          <DialogDescription>{consequencia}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => aoMudar(false)} disabled={pendente}>
            Cancelar
          </Button>
          <Button
            className={perigo ? "bg-destructive hover:bg-destructive/90 text-white" : undefined}
            onClick={aoConfirmar}
            disabled={pendente}
            autoFocus
          >
            {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
            {verbo}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
