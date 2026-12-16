"use client";

import { CalendarPlus, LoaderCircle } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { abrirCompetencia } from "@/features/competencias/actions";
import { ehDataValida, nomeDaCompetencia } from "@/features/competencias/periodo";
import { estadoInicialAbrirCompetencia } from "@/features/competencias/types";

/**
 * O botao "Abrir competência" da barra do topo e o modal dele. O nome sai da
 * data final enquanto se digita, e a consequencia (a aberta e encerrada) esta
 * aqui e so aqui — a tabela nao a repete.
 *
 * As datas sao controladas: o React reseta o formulario depois da action, e a
 * recusa precisa voltar com o que foi digitado.
 */
export function AbrirCompetencia({
  sugestaoInicio,
  aberta,
}: {
  /** Dia seguinte ao fim da ultima competencia, para o calendario seguir sem buraco. */
  sugestaoInicio?: string;
  /** Nome da competencia aberta hoje, que sera encerrada. */
  aberta: string | null;
}) {
  const [aberto, setAberto] = useState(false);
  const [dataInicio, setDataInicio] = useState(sugestaoInicio ?? "");
  const [dataFim, setDataFim] = useState("");
  const [estado, formAction, pendente] = useActionState(
    abrirCompetencia,
    estadoInicialAbrirCompetencia,
  );

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    }

    if (estado.status === "error" && !estado.erros) {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  // Fecha so quando a resposta volta: `<form>` desmontado no meio do envio nao
  // chega a Server Action. Ajuste no render, e nao em efeito (`estado` muda uma
  // vez por envio).
  const [estadoVisto, setEstadoVisto] = useState(estado);

  if (estado !== estadoVisto) {
    setEstadoVisto(estado);

    if (estado.status === "success") {
      setAberto(false);
      setDataFim("");
    }
  }

  const nome = ehDataValida(dataFim) ? nomeDaCompetencia(dataFim) : null;

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <Button size="sm" onClick={() => setAberto(true)}>
        <CalendarPlus aria-hidden />
        Abrir competência
      </Button>

      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Abrir competência</DialogTitle>
          <DialogDescription>
            {nome ? (
              <>
                Vai se chamar <strong className="text-foreground font-medium">{nome}</strong>: o mês
                da data final dá o nome.
              </>
            ) : (
              "O mês da data final dá o nome."
            )}
          </DialogDescription>
        </DialogHeader>

        <form action={formAction} className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dataInicio">Início</Label>
              <Input
                id="dataInicio"
                name="dataInicio"
                type="date"
                value={dataInicio}
                onChange={(evento) => setDataInicio(evento.target.value)}
                aria-invalid={Boolean(estado.erros?.dataInicio)}
                aria-describedby={estado.erros?.dataInicio ? "dataInicio-erro" : undefined}
              />
              {estado.erros?.dataInicio ? (
                <p id="dataInicio-erro" className="text-destructive text-xs">
                  {estado.erros.dataInicio[0]}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dataFim">Fim</Label>
              <Input
                id="dataFim"
                name="dataFim"
                type="date"
                value={dataFim}
                onChange={(evento) => setDataFim(evento.target.value)}
                aria-invalid={Boolean(estado.erros?.dataFim)}
                aria-describedby={estado.erros?.dataFim ? "dataFim-erro" : undefined}
              />
              {estado.erros?.dataFim ? (
                <p id="dataFim-erro" className="text-destructive text-xs">
                  {estado.erros.dataFim[0]}
                </p>
              ) : null}
            </div>
          </div>

          {aberta ? (
            <p className="bg-muted text-muted-foreground rounded-md px-3 py-2">
              <strong className="text-foreground font-medium">{aberta}</strong> é encerrada ao
              abrir. A escala dos postos segue para a nova, com os dias em branco.
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pendente}>
              {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
              {nome ? `Abrir ${nome}` : "Abrir competência"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
