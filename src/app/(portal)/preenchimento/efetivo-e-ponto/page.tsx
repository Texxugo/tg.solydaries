import type { Metadata } from "next";
import { ArrowLeft, CalendarOff, CircleCheck } from "lucide-react";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { exigirAcesso } from "@/features/auth/queries";
import {
  diaDaSemana,
  formatarData,
  formatarPeriodo,
  nomeDaCompetencia,
} from "@/features/competencias/periodo";
import { competenciaEmVigor } from "@/features/competencias/queries";
import { ROTULO_DA_PENDENCIA } from "@/features/preenchimento/automatico";
import { PreencherPeloEfetivo } from "@/features/preenchimento/components/preencher-pelo-efetivo";
import { planejarPeloEfetivoEPonto } from "@/features/preenchimento/efetivo-e-ponto";
import {
  AREA_PREENCHIMENTO,
  ROTA_PREENCHIMENTO,
  SEM_COMPETENCIA,
} from "@/features/preenchimento/types";

export const metadata: Metadata = {
  title: "Efetivo e ponto",
  description:
    "Os dias que o efetivo confirmado e o ponto marcam como trabalhados, e o que ficou de fora.",
};

export default async function EfetivoEPontoPage() {
  await exigirAcesso(AREA_PREENCHIMENTO);

  const [vigor, plano] = await Promise.all([competenciaEmVigor(), planejarPeloEfetivoEPonto()]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-6 py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
            Efetivo e ponto
            {vigor ? (
              <Badge variant="secondary">{nomeDaCompetencia(vigor.competencia.dataFim)}</Badge>
            ) : null}
          </h1>
          {vigor ? (
            <p className="text-muted-foreground text-sm">
              Periodo de {formatarPeriodo(vigor.competencia.dataInicio, vigor.competencia.dataFim)}
              {plano
                ? ` — ${plano.preenchidos} ${plano.preenchidos === 1 ? "dia ja preenchido" : "dias ja preenchidos"}, ${plano.aguardandoPonto} aguardando o ponto.`
                : "."}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link href={ROTA_PREENCHIMENTO}>
              <ArrowLeft aria-hidden />
              Postos
            </Link>
          </Button>
          {vigor && plano ? (
            <PreencherPeloEfetivo
              competenciaId={vigor.competencia.id}
              aMarcar={plano.novos.length}
            />
          ) : null}
        </div>
      </header>

      {!vigor || !plano ? (
        <Alert>
          <CalendarOff aria-hidden />
          <AlertTitle>Nenhuma competencia aberta</AlertTitle>
          <AlertDescription>{SEM_COMPETENCIA}</AlertDescription>
        </Alert>
      ) : plano.pendencias.length === 0 ? (
        <Alert>
          <CircleCheck aria-hidden />
          <AlertTitle>Nenhuma pendencia</AlertTitle>
          <AlertDescription>
            Todo efetivo confirmado nesta competencia ja virou dia na grade ou aguarda o ponto.
          </AlertDescription>
        </Alert>
      ) : (
        <Card>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-6">Dia</TableHead>
                  <TableHead>Posto</TableHead>
                  <TableHead>Pessoa</TableHead>
                  <TableHead className="pr-6">Por que ficou de fora</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plano.pendencias.map((pendencia, indice) => (
                  <TableRow key={`${pendencia.postoId}:${pendencia.data}:${indice}`}>
                    <TableCell className="pl-6 whitespace-nowrap">
                      {formatarData(pendencia.data)}{" "}
                      <span className="text-muted-foreground">{diaDaSemana(pendencia.data)}</span>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`${ROTA_PREENCHIMENTO}/${pendencia.postoId}`}
                        className="underline-offset-4 hover:underline"
                        title={pendencia.postoNome}
                      >
                        {pendencia.postoCodigo}
                      </Link>
                    </TableCell>
                    <TableCell>{pendencia.pessoa}</TableCell>
                    <TableCell className="text-muted-foreground pr-6 whitespace-normal">
                      {ROTULO_DA_PENDENCIA[pendencia.motivo]}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
