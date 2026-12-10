"use client";

import { LoaderCircle, RotateCcw } from "lucide-react";
import { useActionState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { reabrirRelatorio } from "@/features/efetivos/revisao/actions";
import { estadoInicialRevisao, type RevisaoState } from "@/features/efetivos/revisao/types";

/** O descartado por engano volta para a fila. */
export function ReabrirRelatorio({ relatorioId }: { relatorioId: string }) {
  const [, despachar, pendente] = useActionState(
    async (anterior: RevisaoState, dados: FormData) => {
      const resposta = await reabrirRelatorio(anterior, dados);

      if (resposta.status === "success") {
        toast.success(resposta.mensagem);
      } else {
        toast.error(resposta.mensagem);
      }

      return resposta;
    },
    estadoInicialRevisao,
  );

  return (
    <form action={despachar}>
      <input type="hidden" name="relatorioId" value={relatorioId} />
      <Button type="submit" variant="outline" size="sm" disabled={pendente}>
        {pendente ? <LoaderCircle className="animate-spin" /> : <RotateCcw aria-hidden />}
        Voltar para a fila
      </Button>
    </form>
  );
}
