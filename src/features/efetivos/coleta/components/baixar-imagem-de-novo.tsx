"use client";

import { LoaderCircle, RefreshCw } from "lucide-react";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { baixarImagemDeNovo } from "@/features/efetivos/coleta/actions";
import { estadoInicialAcao } from "@/features/efetivos/coleta/types";

/** Tenta de novo o download que falhou (ou que nao chegou a rodar). */
export function BaixarImagemDeNovo({ mensagemId }: { mensagemId: string }) {
  const [estado, formAction, pendente] = useActionState(baixarImagemDeNovo, estadoInicialAcao);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    }

    if (estado.status === "error") {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  return (
    <form action={formAction}>
      <input type="hidden" name="mensagemId" value={mensagemId} />
      <Button type="submit" variant="outline" size="sm" disabled={pendente}>
        {pendente ? <LoaderCircle className="animate-spin" /> : <RefreshCw aria-hidden />}
        Baixar de novo
      </Button>
    </form>
  );
}
