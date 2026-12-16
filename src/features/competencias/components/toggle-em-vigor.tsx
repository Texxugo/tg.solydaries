"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { Switch } from "@/components/ui/switch";
import { consultarCompetencia, encerrarConsulta } from "@/features/competencias/actions";
import { estadoInicialConsulta } from "@/features/competencias/types";

/**
 * O "Em vigor" de uma linha. Um ligado por vez: ligar uma encerrada a coloca em
 * vigor para este usuario (`consultarCompetencia`); desligar a consultada, ou
 * ligar a aberta, volta para a aberta (`encerrarConsulta` com o id da que esta
 * em consulta — a action so apaga a consulta que a tela estava mostrando).
 *
 * A aberta em vigor nao se desliga: o portal sempre trabalha em alguma.
 */
export function ToggleEmVigor({
  competenciaId,
  nome,
  aberta,
  emVigor,
  idEmConsulta,
}: {
  competenciaId: string;
  nome: string;
  aberta: boolean;
  emVigor: boolean;
  /** A competencia encerrada em consulta agora, se houver. */
  idEmConsulta: string | null;
}) {
  const [pendente, iniciar] = useTransition();

  function alternar(ligar: boolean) {
    iniciar(async () => {
      const dados = new FormData();
      const voltar = aberta ? ligar : !ligar;

      dados.set("competenciaId", voltar ? (idEmConsulta ?? "") : competenciaId);

      const resultado = voltar
        ? await encerrarConsulta(estadoInicialConsulta, dados)
        : await consultarCompetencia(estadoInicialConsulta, dados);

      if (resultado.status === "error") {
        toast.error(resultado.mensagem);
      } else if (resultado.mensagem) {
        toast.success(resultado.mensagem);
      }
    });
  }

  return (
    <Switch
      checked={emVigor}
      onCheckedChange={alternar}
      disabled={pendente || (aberta && emVigor)}
      aria-label={`${nome} em vigor`}
    />
  );
}
