"use client";

import { LoaderCircle, Sparkles } from "lucide-react";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { extrairAgora } from "@/features/efetivos/extracao/actions";
import { estadoInicialExtrair } from "@/features/efetivos/extracao/types";

/**
 * Le um dia do grupo sem esperar o job. A chamada leva de segundos a um
 * minuto, e o botao fica girando ate a resposta voltar.
 */
export function ExtrairAgora({
  grupoId,
  dia,
  ligada,
}: {
  grupoId: string;
  dia: string;
  ligada: boolean;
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
    <form action={formAction} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="grupoId" value={grupoId} />
      <div className="space-y-2">
        <Label htmlFor="extrair-dia">Dia</Label>
        <Input id="extrair-dia" name="dia" type="date" defaultValue={dia} required />
      </div>
      <Button type="submit" disabled={pendente || !ligada}>
        {pendente ? <LoaderCircle className="animate-spin" /> : <Sparkles aria-hidden />}
        {pendente ? "Lendo as mensagens..." : "Extrair agora"}
      </Button>
      {ligada ? null : (
        <p className="text-muted-foreground text-sm">
          Extracao desligada: falta a chave da API do Claude.
        </p>
      )}
    </form>
  );
}
