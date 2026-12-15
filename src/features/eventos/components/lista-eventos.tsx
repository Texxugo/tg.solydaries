"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { CABECALHO_FIXO, ROLAGEM_DA_TABELA } from "@/components/lista/faixa-da-lista";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EventoNatureza } from "@/db/schema";
import { classesDaCor, NATUREZAS_EVENTO } from "@/features/eventos/cores";
import type { EventoResumo, ListaDeEventos } from "@/features/eventos/types";
import { cn } from "@/lib/utils";

import { PainelDoEvento } from "./painel-do-evento";

/** As naturezas cujo padrao o previsto da grade escreve: sem elas, a faixa P nasce em branco. */
const PADROES_DO_PREVISTO = ["trabalho", "folga"] as const satisfies readonly EventoNatureza[];

type Painel = {
  aberto: boolean;
  evento: EventoResumo | null;
  natureza?: EventoNatureza;
  /** Muda a cada abertura: o painel remonta com os campos do evento escolhido. */
  vez: number;
};

/**
 * O catalogo agrupado por natureza, com o cadastro e a edicao num painel
 * lateral sobre a lista. O "Novo evento" da barra mora aqui, e nao na pagina,
 * porque e ele que abre o painel.
 */
export function ListaEventos({
  eventos,
  padroes,
  semRecorte,
}: Omit<ListaDeEventos, "foraPelaSituacao"> & {
  /** A lista mostra todos os eventos (chip desligado): o aviso de padrao vale. */
  semRecorte: boolean;
}) {
  const [painel, setPainel] = useState<Painel>({ aberto: false, evento: null, vez: 0 });

  function abrir(evento: EventoResumo | null, natureza?: EventoNatureza) {
    setPainel((atual) => ({ aberto: true, evento, natureza, vez: atual.vez + 1 }));
  }

  /** O aviso abre o primeiro evento ativo da natureza; sem nenhum, um novo nela. */
  function marcarPadrao(natureza: EventoNatureza) {
    abrir(eventos.find((evento) => evento.ativo && evento.natureza === natureza) ?? null, natureza);
  }

  const faltando = PADROES_DO_PREVISTO.filter((natureza) => !padroes[natureza]);
  const grupos = NATUREZAS_EVENTO.map((natureza) => ({
    ...natureza,
    eventos: eventos.filter((evento) => evento.natureza === natureza.id),
  })).filter((grupo) => grupo.eventos.length > 0);

  return (
    <>
      <BarraDaPagina
        contagem={eventos.length}
        acoes={
          <Button size="sm" onClick={() => abrir(null)}>
            <Plus aria-hidden />
            Novo evento
          </Button>
        }
      />

      {faltando.map((natureza) => {
        const rotulo = NATUREZAS_EVENTO.find((item) => item.id === natureza)?.rotulo;

        return (
          <div
            key={natureza}
            role="status"
            className="border-aviso/30 bg-aviso/10 flex items-center gap-3 border-b px-4 py-2"
          >
            <span className="bg-aviso size-1.5 shrink-0 rounded-full" aria-hidden />
            <span className="flex-1">
              Sem padrão de {rotulo}: o previsto da grade nasce em branco.
            </span>
            <Button size="sm" variant="outline" onClick={() => marcarPadrao(natureza)}>
              Definir o padrão de {rotulo}
            </Button>
          </div>
        );
      })}

      {grupos.length === 0 ? (
        <p className="text-muted-foreground px-4 py-10 text-center">
          {semRecorte ? "Nenhum evento cadastrado." : "Nenhum evento nesta situação."}
        </p>
      ) : (
        <Table containerClassName={ROLAGEM_DA_TABELA}>
          <TableHeader className={CABECALHO_FIXO}>
            <TableRow>
              <TableHead className="w-24 pl-4">Sigla</TableHead>
              <TableHead>Nome</TableHead>
              <TableHead className="w-72">Pede</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {grupos.map((grupo) => (
              <Grupo key={grupo.id} grupo={grupo} aoAbrir={abrir} />
            ))}
          </TableBody>
        </Table>
      )}

      <PainelDoEvento
        key={painel.vez}
        aberto={painel.aberto}
        aoMudar={(aberto) => setPainel((atual) => ({ ...atual, aberto }))}
        evento={painel.evento}
        naturezaInicial={painel.natureza}
        padroes={padroes}
      />
    </>
  );
}

function Grupo({
  grupo,
  aoAbrir,
}: {
  grupo: (typeof NATUREZAS_EVENTO)[number] & { eventos: EventoResumo[] };
  aoAbrir: (evento: EventoResumo) => void;
}) {
  return (
    <>
      <TableRow className="bg-muted/40 hover:bg-muted/40">
        <TableCell colSpan={3} className="pl-4">
          <span className="font-medium">{grupo.rotulo}</span>
          <span className="text-muted-foreground ml-2 tabular-nums">
            {grupo.eventos.length} · {grupo.efeito}
          </span>
        </TableCell>
      </TableRow>

      {grupo.eventos.map((evento) => {
        const pede = [
          evento.exigeHorario ? "horário" : null,
          evento.exigePessoa ? "pessoa" : null,
          evento.exigeDestino ? "posto" : null,
          evento.exigeDiaTrabalhado ? "dia trabalhado" : null,
        ].filter((item) => item !== null);

        return (
          <TableRow
            key={evento.id}
            className={cn("cursor-pointer", !evento.ativo && "text-muted-foreground")}
            onClick={(clique) => {
              if (!(clique.target as HTMLElement).closest("button")) {
                aoAbrir(evento);
              }
            }}
          >
            <TableCell className="pl-4">
              {/* O teclado chega pelo botao; o clique na linha so poupa mirar nele. */}
              <button
                type="button"
                onClick={() => aoAbrir(evento)}
                aria-label={`Editar ${evento.codigo} (${evento.rotulo})`}
                className={cn(
                  "inline-flex h-6 min-w-8 items-center justify-center rounded-sm px-1.5 font-mono text-xs font-medium",
                  classesDaCor(evento.cor),
                  !evento.ativo && "opacity-60",
                )}
              >
                {evento.codigo}
              </button>
            </TableCell>
            <TableCell className="max-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <span className={cn("shrink-0", evento.ativo && "font-medium")}>
                  {evento.rotulo}
                </span>
                {evento.padrao && evento.ativo ? (
                  <span className="text-primary bg-primary/10 shrink-0 rounded-full px-1.5 text-xs">
                    padrão
                  </span>
                ) : null}
                {!evento.ativo ? (
                  <span className="bg-muted shrink-0 rounded-full px-1.5 text-xs">Inativo</span>
                ) : null}
                {evento.descricao ? (
                  <span className="text-muted-foreground truncate">{evento.descricao}</span>
                ) : null}
              </div>
            </TableCell>
            <TableCell>
              {pede.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {pede.map((item) => (
                    <span key={item} className="rounded-sm border px-1.5 text-xs">
                      {item}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-muted-foreground">Só a sigla</span>
              )}
            </TableCell>
          </TableRow>
        );
      })}
    </>
  );
}
