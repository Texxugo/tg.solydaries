"use client";

import { Minus, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import type { Ciclo } from "../jornada";

/** Os ciclos mais comuns, a um clique. As 12 horas do 12x36 estao no horario. */
export const MODELOS_DE_CICLO: readonly { rotulo: string; diasCiclo: number; folgas: number[] }[] =
  [
    { rotulo: "5x2", diasCiclo: 7, folgas: [6, 7] },
    { rotulo: "6x1", diasCiclo: 7, folgas: [7] },
    { rotulo: "12x36", diasCiclo: 2, folgas: [2] },
    { rotulo: "4x2", diasCiclo: 6, folgas: [5, 6] },
    { rotulo: "5x1", diasCiclo: 6, folgas: [6] },
  ];

/**
 * Os modelos e o "Dias no ciclo" com − e +: o que muda o tamanho do ciclo. Quem
 * decide o que fazer com as folgas que caem fora e o dono do estado (`aoMudar`
 * recebe o ciclo inteiro).
 */
export function ModelosDoCiclo({
  ciclo,
  maximo,
  aoMudar,
}: {
  ciclo: Ciclo;
  maximo: number;
  aoMudar: (ciclo: Ciclo) => void;
}) {
  const modeloAtivo = MODELOS_DE_CICLO.find(
    (modelo) =>
      modelo.diasCiclo === ciclo.diasCiclo &&
      modelo.folgas.length === ciclo.folgas.length &&
      modelo.folgas.every((dia) => ciclo.folgas.includes(dia)),
  );

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex gap-1" role="group" aria-label="Modelos de ciclo">
        {MODELOS_DE_CICLO.map((modelo) => (
          <Button
            key={modelo.rotulo}
            type="button"
            size="sm"
            variant={modeloAtivo === modelo ? "secondary" : "ghost"}
            className={cn(modeloAtivo === modelo && "ring-border ring-1")}
            aria-pressed={modeloAtivo === modelo}
            onClick={() => aoMudar({ diasCiclo: modelo.diasCiclo, folgas: [...modelo.folgas] })}
          >
            {modelo.rotulo}
          </Button>
        ))}
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-muted-foreground">Dias no ciclo</span>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Um dia a menos"
          disabled={ciclo.diasCiclo <= 1}
          onClick={() =>
            aoMudar({
              diasCiclo: ciclo.diasCiclo - 1,
              folgas: ciclo.folgas.filter((dia) => dia < ciclo.diasCiclo),
            })
          }
        >
          <Minus aria-hidden />
        </Button>
        <span className="w-6 text-center font-medium tabular-nums">{ciclo.diasCiclo}</span>
        <Button
          type="button"
          variant="outline"
          size="icon-sm"
          aria-label="Um dia a mais"
          disabled={ciclo.diasCiclo >= maximo}
          onClick={() => aoMudar({ diasCiclo: ciclo.diasCiclo + 1, folgas: ciclo.folgas })}
        >
          <Plus aria-hidden />
        </Button>
      </div>
    </div>
  );
}

/**
 * Um quadradinho por dia do ciclo: cheio e trabalho, contorno e folga. O clique
 * e de quem usa — nas escalas abre o dia, no contrato do posto troca entre
 * trabalho e folga.
 */
export function QuadradinhosDoCiclo({
  ciclo,
  aoClicar,
  aberto = null,
  ajustados = [],
  comErro = [],
  descreverClique,
}: {
  ciclo: Ciclo;
  aoClicar: (dia: number) => void;
  /** O dia aberto, com o anel azul. */
  aberto?: number | null;
  /** Dias com o ponto ambar ("ajustado"). */
  ajustados?: readonly number[];
  comErro?: readonly number[];
  /** O que o clique faz, para o leitor de tela e o `title`. */
  descreverClique?: (dia: number, folga: boolean) => string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dias do ciclo">
      {Array.from({ length: ciclo.diasCiclo }, (_, indice) => {
        const dia = indice + 1;
        const folga = ciclo.folgas.includes(dia);
        const ajustado = ajustados.includes(dia);
        const descricao = `Dia ${dia}: ${folga ? "folga" : "trabalho"}${ajustado ? ", ajustado" : ""}`;

        return (
          <button
            key={dia}
            type="button"
            onClick={() => aoClicar(dia)}
            aria-pressed={aberto === dia}
            aria-label={descricao}
            title={descreverClique ? `${descricao}. ${descreverClique(dia, folga)}` : descricao}
            className={cn(
              "relative grid size-8 place-items-center rounded-md text-xs font-medium tabular-nums transition-colors",
              folga
                ? "border-input text-muted-foreground hover:bg-accent border"
                : "bg-foreground/85 text-background hover:bg-foreground",
              aberto === dia && "ring-primary ring-2 ring-offset-1",
              comErro.includes(dia) && "ring-destructive ring-2",
            )}
          >
            {dia}
            {ajustado ? (
              <span className="bg-aviso ring-background absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
