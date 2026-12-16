"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { extrairAgora } from "@/features/efetivos/extracao/actions";
import { estadoInicialExtrair } from "@/features/efetivos/extracao/types";

/**
 * Le o dia aberto do grupo sem esperar o job. A chamada leva de segundos a um
 * minuto, e o botao fica girando ate a resposta voltar.
 */
export function ExtrairAgora({
  grupoId,
  dia,
  ligada,
  variant = "outline",
}: {
  grupoId: string;
  dia: string;
  ligada: boolean;
  variant?: "outline" | "default";
}) {
  const [estado, formAction, pendente] = useActionState(extrairAgora, estadoInicialExtrair);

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
      <input type="hidden" name="grupoId" value={grupoId} />
      <input type="hidden" name="dia" value={dia} />
      <Button
        type="submit"
        size="sm"
        variant={variant}
        disabled={pendente || !ligada}
        title={ligada ? undefined : "Extração desligada: falta a chave da API do Claude."}
      >
        {pendente ? <LoaderCircle className="animate-spin" /> : <Sparkles aria-hidden />}
        {pendente ? "Lendo as mensagens…" : "Extrair agora"}
      </Button>
    </form>
  );
}
