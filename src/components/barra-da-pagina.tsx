"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

/**
 * Os encaixes da barra do topo. A barra mora no layout, que nao sabe que
 * pagina esta desenhando; a pagina preenche os encaixes por portal.
 */
export const ENCAIXE_TITULO = "barra-do-topo-titulo";
export const ENCAIXE_ACOES = "barra-do-topo-acoes";

const nadaMuda = () => () => {};

/**
 * O elemento do encaixe, ou `null` no servidor. `useSyncExternalStore` com
 * snapshot de servidor nulo: a hidratacao sai igual ao HTML e o React desenha
 * o portal logo em seguida, sem efeito com `setState`.
 */
function useEncaixe(id: string) {
  return useSyncExternalStore(
    nadaMuda,
    () => document.getElementById(id),
    () => null,
  );
}

/**
 * O que a pagina poe na barra do topo: trechos do caminho depois do item do
 * menu (o nome do funcionario aberto, o posto da grade), a contagem ao lado do
 * titulo e as acoes principais, a direita.
 *
 * O titulo grande no corpo da pagina deixa de existir: o caminho na barra ja
 * diz onde se esta.
 */
export function BarraDaPagina({
  trilha,
  contagem,
  acoes,
}: {
  /** Trechos depois do item do menu, do mais geral ao mais especifico. */
  trilha?: React.ReactNode[];
  contagem?: React.ReactNode;
  acoes?: React.ReactNode;
}) {
  const titulo = useEncaixe(ENCAIXE_TITULO);
  const direita = useEncaixe(ENCAIXE_ACOES);

  return (
    <>
      {titulo
        ? createPortal(
            <>
              {trilha?.map((trecho, posicao) => (
                <span key={posicao} className="flex min-w-0 items-center gap-1.5">
                  <span className="text-icone" aria-hidden>
                    ›
                  </span>
                  <span className="truncate font-medium">{trecho}</span>
                </span>
              ))}
              {contagem !== undefined && contagem !== null ? (
                <span className="text-muted-foreground ml-1 tabular-nums">{contagem}</span>
              ) : null}
            </>,
            titulo,
          )
        : null}
      {direita && acoes ? createPortal(acoes, direita) : null}
    </>
  );
}
