"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Input } from "@/components/ui/input";
import { normalizarBusca } from "@/features/efetivos/components/caixa-de-busca";
import {
  FILTROS_DOS_POSTOS,
  ROTULOS_DOS_FILTROS,
  hrefDoDiaDeEfetivo,
  type FiltroDosPostos,
  type PostoDoDia,
} from "@/features/efetivos/types";
import { nomeParaExibir } from "@/lib/nome";
import { cn } from "@/lib/utils";

function noFiltro(posto: PostoDoDia, filtro: FiltroDosPostos) {
  switch (filtro) {
    case "a_confirmar":
      return posto.aConfirmar > 0;
    case "sem_efetivo":
      return posto.lancados === 0;
    case "faltas":
      return posto.faltas > 0;
    case "conflitos":
      return posto.conflitos > 0;
  }
}

/** O ponto de estado: a falta e o conflito vem antes do resto. */
function corDoPonto(posto: PostoDoDia) {
  if (posto.faltas > 0) return "bg-destructive";
  if (posto.conflitos > 0) return "bg-aviso";
  if (posto.aConfirmar > 0) return "bg-primary";
  if (posto.lancados > 0) return "bg-ok";
  return "bg-icone";
}

function resumo(posto: PostoDoDia) {
  if (posto.lancados === 0) {
    return posto.aConfirmar > 0 ? `${posto.lidas} lidas · a confirmar` : "sem efetivo";
  }

  return [
    String(posto.lancados),
    posto.conflitos
      ? `${posto.conflitos} ${posto.conflitos === 1 ? "conflito" : "conflitos"}`
      : null,
    posto.faltas ? `${posto.faltas} ${posto.faltas === 1 ? "falta" : "faltas"}` : null,
    posto.aConfirmar ? "a confirmar" : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Os postos ativos do dia, a esquerda da tela: quantos ja tem efetivo, os
 * chips que recortam a lista (`?filtro=`) e uma linha por posto com o ponto de
 * estado e o resumo. E ela que escolhe o posto da direita (`?posto=`).
 */
export function PostosDoDia({
  postos,
  data,
  postoId,
  filtro,
}: {
  postos: PostoDoDia[];
  data: string;
  postoId: string | null;
  filtro: FiltroDosPostos | null;
}) {
  const [busca, setBusca] = useState("");

  const comEfetivo = postos.filter((posto) => posto.lancados > 0).length;
  const soAConfirmar = postos.filter(
    (posto) => posto.lancados === 0 && posto.aConfirmar > 0,
  ).length;
  const total = Math.max(postos.length, 1);

  const procurado = normalizarBusca(busca);
  const visiveis = postos
    .filter((posto) => !filtro || noFiltro(posto, filtro))
    .filter(
      (posto) =>
        !procurado ||
        normalizarBusca(posto.codigo).includes(procurado) ||
        normalizarBusca(posto.nome).includes(procurado),
    );

  return (
    <div className="flex min-h-0 flex-col">
      <div className="space-y-3 border-b p-4">
        <div className="space-y-1.5">
          <p className="text-sm">
            <span className="font-medium tabular-nums">
              {comEfetivo} de {postos.length}
            </span>{" "}
            <span className="text-muted-foreground">postos com efetivo</span>
          </p>
          <div className="bg-muted flex h-1.5 overflow-hidden rounded-full" aria-hidden>
            <span className="bg-ok" style={{ width: `${(comEfetivo / total) * 100}%` }} />
            <span className="bg-primary" style={{ width: `${(soAConfirmar / total) * 100}%` }} />
          </div>
        </div>

        <nav aria-label="Recortes" className="flex flex-wrap gap-1.5">
          {FILTROS_DOS_POSTOS.map((opcao) => {
            const quantos = postos.filter((posto) => noFiltro(posto, opcao)).length;
            const ativo = filtro === opcao;

            return (
              <Link
                key={opcao}
                href={hrefDoDiaDeEfetivo({ data, postoId, filtro: ativo ? null : opcao })}
                aria-current={ativo ? "true" : undefined}
                className={cn(
                  "inline-flex h-6 items-center gap-1.5 rounded-full border px-2 text-xs",
                  ativo
                    ? "border-primary bg-primary/10 text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {ROTULOS_DOS_FILTROS[opcao]}
                <span className="tabular-nums">{quantos}</span>
              </Link>
            );
          })}
        </nav>

        <div className="relative">
          <Search
            aria-hidden
            className="text-icone pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2"
          />
          <Input
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar posto"
            aria-label="Buscar posto"
            className="pl-7"
          />
        </div>
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto py-1">
        {visiveis.length === 0 ? (
          <li className="text-muted-foreground px-4 py-6 text-center text-sm">
            Nenhum posto neste recorte.
          </li>
        ) : null}
        {visiveis.map((posto) => {
          const escolhido = posto.id === postoId;

          return (
            <li key={posto.id}>
              <Link
                href={hrefDoDiaDeEfetivo({ data, postoId: posto.id, filtro })}
                aria-current={escolhido ? "page" : undefined}
                scroll={false}
                className={cn(
                  "mx-2 flex items-center gap-2 rounded-md px-2 py-1.5 text-sm",
                  escolhido ? "bg-accent" : "hover:bg-accent/60",
                )}
              >
                <span
                  aria-hidden
                  className={cn("size-1.5 shrink-0 rounded-full", corDoPonto(posto))}
                />
                <span className="font-mono text-xs">{posto.codigo}</span>
                <span className="text-muted-foreground min-w-0 flex-1 truncate">
                  {nomeParaExibir(posto.nome)}
                </span>
                <span
                  className={cn(
                    "shrink-0 text-xs tabular-nums",
                    posto.lancados === 0 && posto.aConfirmar === 0
                      ? "text-muted-foreground"
                      : posto.faltas > 0
                        ? "text-destructive"
                        : posto.conflitos > 0
                          ? "text-aviso"
                          : posto.lancados === 0
                            ? "text-primary"
                            : "text-foreground",
                  )}
                >
                  {resumo(posto)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
