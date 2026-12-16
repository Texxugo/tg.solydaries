"use client";

import { Plus, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { ChipSituacao } from "@/components/chip-situacao";
import { Button } from "@/components/ui/button";
import type { EscalaParaAtribuicao } from "@/features/escalas/types";
import type { EventoDaGrade } from "@/features/eventos/types";
import type { FuncaoResumo, PeriodoDaPrevia, PostoResumo } from "@/features/postos/types";
import { rotuloDasVigencias } from "@/features/preenchimento/previsto";
import { cn } from "@/lib/utils";

import { FaixaDaCompetencia } from "./faixa-da-competencia";
import { PainelDaFuncao } from "./painel-da-funcao";

/**
 * As funcoes do posto: um cartao por funcao, que e o proprio clique. O cartao
 * responde de saida o que quase sempre se quer saber — o contrato em uma linha
 * e em que dias cada turma trabalha no periodo —, e editar abre o painel
 * lateral.
 */
export function FuncoesDoPosto({
  posto,
  eventosDeTrabalho,
  escalas,
  periodo,
}: {
  posto: PostoResumo;
  eventosDeTrabalho: readonly EventoDaGrade[];
  escalas: readonly EscalaParaAtribuicao[];
  periodo: PeriodoDaPrevia;
}) {
  // O alvo fica quando o painel fecha: trocar a `key` no fechamento cortaria a
  // animacao de saida.
  const [painel, setPainel] = useState<{ alvo: string; aberto: boolean; recem: boolean }>({
    alvo: "nova",
    aberto: false,
    recem: false,
  });

  const funcao = posto.funcoes.find((atual) => atual.id === painel.alvo) ?? null;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Funções</h2>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setPainel({ alvo: "nova", aberto: true, recem: false })}
        >
          <Plus aria-hidden />
          Adicionar função
        </Button>
      </div>

      {posto.funcoes.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-4 text-center">
          Este posto ainda não tem função. É a função que vira faixa na grade.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {posto.funcoes.map((atual) => (
            <CartaoDaFuncao
              key={atual.id}
              funcao={atual}
              periodo={periodo}
              aoAbrir={() => setPainel({ alvo: atual.id, aberto: true, recem: false })}
            />
          ))}
        </div>
      )}

      <PainelDaFuncao
        key={painel.alvo}
        aberto={painel.aberto && (painel.alvo === "nova" || funcao !== null)}
        aoMudar={(aberto) => setPainel((atual) => ({ ...atual, aberto }))}
        postoId={posto.id}
        rotuloDoPosto={`${posto.codigo} · ${posto.nome}`}
        funcao={painel.alvo === "nova" ? null : funcao}
        eventosDeTrabalho={eventosDeTrabalho}
        escalas={escalas}
        periodo={periodo}
        aoCriar={(funcaoId) => setPainel({ alvo: funcaoId, aberto: true, recem: true })}
        recemCriada={painel.recem}
      />
    </section>
  );
}

function CartaoDaFuncao({
  funcao,
  periodo,
  aoAbrir,
}: {
  funcao: FuncaoResumo;
  periodo: PeriodoDaPrevia;
  aoAbrir: () => void;
}) {
  const escala = funcao.vigencias.filter((vigencia) => vigencia.turma === "escala");
  const contraescala = funcao.vigencias.filter((vigencia) => vigencia.turma === "contraescala");
  // Vigencia sem escala escolhida (a de antes das escalas cadastradas) nao
  // preve nada: e cadastro faltando, e o cartao diz isso antes da faixa.
  const semEscala = [...escala, ...contraescala].filter((vigencia) => !vigencia.escala);

  return (
    <button
      type="button"
      onClick={aoAbrir}
      className={cn(
        "bg-card hover:border-foreground/25 focus-visible:ring-ring/50 flex w-full flex-col gap-2 rounded-lg border px-4 py-3 text-left shadow-xs transition-colors outline-none focus-visible:ring-3",
        !funcao.ativa && "opacity-60",
      )}
    >
      <span className="flex items-center gap-2">
        <span className="font-medium">{funcao.nome}</span>
        {funcao.eventoTrabalhoCodigo ? (
          <span
            className="bg-muted rounded px-1.5 font-mono text-xs"
            title="Sigla dos dias de trabalho"
          >
            {funcao.eventoTrabalhoCodigo}
          </span>
        ) : null}
        {funcao.ativa ? null : <ChipSituacao tom="neutro">Inativa</ChipSituacao>}
        <span className="text-muted-foreground ml-auto text-xs">Editar</span>
      </span>

      {escala.length > 0 && semEscala.length > 0 ? (
        <span className="text-aviso flex items-center gap-1.5">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
          {semEscala.length === 1
            ? "Uma vigência sem escala escolhida"
            : `${semEscala.length} vigências sem escala escolhida`}{" "}
          — esses dias saem sem previsto
        </span>
      ) : null}
      {escala.length === 0 ? (
        <span className="text-aviso flex items-center gap-1.5">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
          Sem escala definida — a faixa nasce em branco na grade
        </span>
      ) : (
        <>
          <span className="text-muted-foreground flex flex-col">
            <span>Escala {rotuloDasVigencias(escala)}</span>
            {contraescala.length > 0 ? (
              <span>Contraescala {rotuloDasVigencias(contraescala)}</span>
            ) : null}
          </span>
          <FaixaDaCompetencia
            periodo={periodo}
            turmas={[
              { rotulo: "Escala", vigencias: escala },
              ...(contraescala.length > 0
                ? [{ rotulo: "Contraescala", vigencias: contraescala }]
                : []),
            ]}
          />
        </>
      )}
    </button>
  );
}
