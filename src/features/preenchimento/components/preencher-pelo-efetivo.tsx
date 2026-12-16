"use client";

import { LoaderCircle, Stamp } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { preencherPeloEfetivo } from "@/features/preenchimento/actions";
import { estadoInicialPreencherDias } from "@/features/preenchimento/types";

/**
 * O botao que refaz o preenchimento automatico da competencia. Sem campo
 * nenhum alem da competencia em que a tela foi desenhada: a regra e uma so, e
 * o que ela grava ja esta listado na tela.
 */
export function PreencherPeloEfetivo({
  competenciaId,
  aMarcar,
}: {
  competenciaId: string;
  /** Quantos dias a leitura desta tela marcaria — o numero no botao. */
  aMarcar: number;
}) {
  const [enviando, iniciar] = useTransition();

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const formData = new FormData(evento.currentTarget);

    iniciar(async () => {
      const resposta = await preencherPeloEfetivo(estadoInicialPreencherDias, formData);

      if (resposta.status === "success") {
        toast.success(resposta.mensagem);
      } else {
        toast.error(resposta.mensagem ?? "Não foi possível marcar os dias.");
      }
    });
  }

  return (
    <form onSubmit={enviar}>
      <input type="hidden" name="competenciaId" value={competenciaId} />
      <Button type="submit" size="sm" disabled={enviando || aMarcar === 0}>
        {enviando ? <LoaderCircle aria-hidden className="animate-spin" /> : <Stamp aria-hidden />}
        {aMarcar > 0
          ? `Marcar ${aMarcar} ${aMarcar === 1 ? "dia" : "dias"} como trabalhado`
          : "Nada a marcar agora"}
      </Button>
    </form>
  );
}
