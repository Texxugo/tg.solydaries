import { CalendarOff } from "lucide-react";

import { ChipSituacao } from "@/components/chip-situacao";
import { EstadoVazio } from "@/components/estado-vazio";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  FUSO_DO_PORTAL,
  formatarPeriodo,
  nomeDaCompetencia,
} from "@/features/competencias/periodo";
import type { CompetenciaResumo } from "@/features/competencias/types";
import { cn } from "@/lib/utils";

import { ToggleEmVigor } from "./toggle-em-vigor";

const formatador = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: FUSO_DO_PORTAL,
});

/**
 * A tela de competencias e esta tabela: nome, periodo, situacao e o toggle
 * "Em vigor". A consequencia de abrir e a regra do nome ficam no modal; a
 * competencia em vigor, na barra do topo.
 */
export function ListaCompetencias({
  competencias,
  idEmVigor,
  idEmConsulta,
}: {
  competencias: CompetenciaResumo[];
  idEmVigor: string | null;
  /** Competencia encerrada que este usuario pos em vigor, se houver. */
  idEmConsulta: string | null;
}) {
  if (competencias.length === 0) {
    return (
      <EstadoVazio
        icone={CalendarOff}
        titulo="Nenhuma competência ainda"
        motivo="Sem competência aberta o portal não grava dados. Abra a primeira pelo botão no topo."
      />
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Competência</TableHead>
          <TableHead>Período</TableHead>
          <TableHead>Situação</TableHead>
          <TableHead className="w-24 text-right">Em vigor</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {competencias.map((competencia) => {
          const nome = nomeDaCompetencia(competencia.dataFim);
          const emVigor = competencia.id === idEmVigor;
          const aberta = competencia.status === "aberta";

          return (
            <TableRow
              key={competencia.id}
              className={cn(emVigor && "bg-accent/50 hover:bg-accent/60")}
            >
              <TableCell className="font-medium">{nome}</TableCell>
              <TableCell className="text-muted-foreground tabular-nums">
                {formatarPeriodo(competencia.dataInicio, competencia.dataFim)}
              </TableCell>
              <TableCell>
                {aberta ? (
                  <ChipSituacao tom="destaque">Aberta</ChipSituacao>
                ) : (
                  <span className="text-muted-foreground">
                    {competencia.encerradaEm
                      ? `Encerrada em ${formatador.format(competencia.encerradaEm)}`
                      : "Encerrada"}
                  </span>
                )}
              </TableCell>
              <TableCell className="text-right">
                <ToggleEmVigor
                  competenciaId={competencia.id}
                  nome={nome}
                  aberta={aberta}
                  emVigor={emVigor}
                  idEmConsulta={idEmConsulta}
                />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
