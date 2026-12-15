import type { Metadata } from "next";
import { CalendarOff, CircleCheck } from "lucide-react";
import Link from "next/link";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { EstadoVazio } from "@/components/estado-vazio";
import { CABECALHO_FIXO, FaixaDaLista, ROLAGEM_DA_TABELA } from "@/components/lista/faixa-da-lista";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { exigirAcesso } from "@/features/auth/queries";
import { diaDaSemana, formatarData } from "@/features/competencias/periodo";
import { competenciaEmVigor } from "@/features/competencias/queries";
import { ROTULO_DA_PENDENCIA } from "@/features/preenchimento/automatico";
import { PreencherPeloEfetivo } from "@/features/preenchimento/components/preencher-pelo-efetivo";
import { planejarPeloEfetivoEPonto } from "@/features/preenchimento/efetivo-e-ponto";
import { AREA_PREENCHIMENTO, ROTA_PREENCHIMENTO } from "@/features/preenchimento/types";
import { nomeParaExibir } from "@/lib/nome";

export const metadata: Metadata = {
  title: "Efetivo e ponto",
  description:
    "Os dias que o efetivo confirmado e o ponto marcam como trabalhados, e o que ficou de fora.",
};

export default async function EfetivoEPontoPage() {
  await exigirAcesso(AREA_PREENCHIMENTO);

  const [vigor, plano] = await Promise.all([competenciaEmVigor(), planejarPeloEfetivoEPonto()]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BarraDaPagina
        trilha={["Efetivo e ponto"]}
        contagem={plano?.pendencias.length}
        acoes={
          vigor && plano ? (
            <PreencherPeloEfetivo
              competenciaId={vigor.competencia.id}
              aMarcar={plano.novos.length}
            />
          ) : null
        }
      />

      {!vigor || !plano ? (
        <EstadoVazio
          icone={CalendarOff}
          titulo="Nenhuma competência aberta"
          motivo="O preenchimento pelo efetivo e ponto vale para a competência em vigor."
          acao={
            <Link href="/competencias" className="text-primary hover:underline">
              Abrir competência
            </Link>
          }
        />
      ) : (
        <>
          <FaixaDaLista>
            <span className="text-muted-foreground">
              {plano.preenchidos}{" "}
              {plano.preenchidos === 1 ? "dia já preenchido" : "dias já preenchidos"} ·{" "}
              {plano.aguardandoPonto} aguardando o ponto
            </span>
          </FaixaDaLista>

          {plano.pendencias.length === 0 ? (
            <EstadoVazio
              icone={CircleCheck}
              titulo="Nenhuma pendência"
              motivo="Todo efetivo confirmado nesta competência já virou dia na grade ou aguarda o ponto."
            />
          ) : (
            <Table containerClassName={ROLAGEM_DA_TABELA}>
              <TableHeader className={CABECALHO_FIXO}>
                <TableRow>
                  <TableHead className="w-32">Dia</TableHead>
                  <TableHead className="w-24">Posto</TableHead>
                  <TableHead>Pessoa</TableHead>
                  <TableHead>Por que ficou de fora</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plano.pendencias.map((pendencia, indice) => (
                  <TableRow key={`${pendencia.postoId}:${pendencia.data}:${indice}`}>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      <span className="text-muted-foreground">{diaDaSemana(pendencia.data)}</span>{" "}
                      {formatarData(pendencia.data)}
                    </TableCell>
                    <TableCell className="font-mono">
                      <Link
                        href={`${ROTA_PREENCHIMENTO}/${pendencia.postoId}`}
                        className="hover:underline"
                        title={pendencia.postoNome}
                      >
                        {pendencia.postoCodigo}
                      </Link>
                    </TableCell>
                    <TableCell className="font-medium">
                      {nomeParaExibir(pendencia.pessoa)}
                    </TableCell>
                    <TableCell className="text-muted-foreground whitespace-normal">
                      {ROTULO_DA_PENDENCIA[pendencia.motivo]}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </>
      )}
    </div>
  );
}
