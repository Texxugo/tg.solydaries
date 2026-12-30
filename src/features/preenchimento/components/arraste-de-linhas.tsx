"use client";

import { useCallback, useEffect, useRef } from "react";

import { moverNaOrdem } from "@/features/preenchimento/ordem";

/** Quanto o ponteiro anda antes de o clique no nome virar arraste. */
const FOLGA_DO_CLIQUE = 5;

/** A faixa, em pixels, junto das bordas da area que rola sozinha durante o arraste. */
const BORDA_DA_ROLAGEM = 56;

/** A ordem nova da funcao, com a de antes para o caso de o servidor recusar. */
export type AoReordenar = (funcaoId: string, ids: string[], antes: string[]) => void;

/** O gesto em andamento, do botao apertado ate soltar. */
type Gesto = {
  ponteiro: number;
  linha: HTMLElement;
  funcaoId: string;
  linhaId: string;
  nome: string;
  inicio: { x: number; y: number };
  x: number;
  y: number;
  arrastando: boolean;
  antesDe: string | null;
  quadro: number;
};

/**
 * Arrastar a linha pelo nome, dentro da propria funcao.
 *
 * O nome continua sendo um botao: o clique abre a pessoa, e so depois de andar
 * alguns pixels o gesto vira arraste — ai o clique que o navegador dispara ao
 * soltar e ignorado (`foiArraste()`). No teclado, Alt+↑ e Alt+↓ no nome fazem o
 * mesmo.
 *
 * **Nada disto e estado do React.** A tabela tem mais de seiscentas celulas, e
 * um `setState` por movimento do mouse as redesenharia a cada pixel. A linha de
 * destino e a etiqueta que segue o ponteiro sao dois elementos mexidos direto;
 * a tabela so redesenha ao soltar, quando a ordem muda de verdade.
 *
 * A posicao sai do DOM (`tbody[data-linha]`), que esta sempre na ordem que a
 * pessoa ve. A linha nao anda enquanto se arrasta: ela fica apagada no lugar, e
 * o traco azul diz onde vai cair.
 */
export function useArrasteDeLinhas(aoReordenar: AoReordenar) {
  const tabela = useRef<HTMLTableElement>(null);
  const traco = useRef<HTMLDivElement>(null);
  const etiqueta = useRef<HTMLDivElement>(null);
  const aviso = useRef<HTMLDivElement>(null);
  const gesto = useRef<Gesto | null>(null);
  const acabouDeArrastar = useRef(false);
  const desligar = useRef<(() => void) | null>(null);

  // A tela pode sair do ar no meio do gesto (navegacao pelo teclado).
  useEffect(() => () => desligar.current?.(), []);

  const linhasDaFuncao = useCallback(
    (funcaoId: string) =>
      [...(tabela.current?.querySelectorAll<HTMLElement>("tbody[data-linha]") ?? [])].filter(
        (linha) => linha.dataset.funcao === funcaoId,
      ),
    [],
  );

  const concluir = useCallback(
    (funcaoId: string, linhaId: string, nome: string, antesDe: string | null) => {
      const antes = linhasDaFuncao(funcaoId).flatMap((linha) => linha.dataset.linha ?? []);
      const ids = moverNaOrdem(antes, linhaId, antesDe);

      if (ids.every((id, indice) => id === antes[indice])) {
        return;
      }

      aoReordenar(funcaoId, ids, antes);

      if (aviso.current) {
        aviso.current.textContent = `${nome}: posição ${ids.indexOf(linhaId) + 1} de ${ids.length}.`;
      }
    },
    [aoReordenar, linhasDaFuncao],
  );

  const aoApertar = useCallback(
    (
      evento: React.PointerEvent<HTMLElement>,
      { funcaoId, linhaId, nome }: { funcaoId: string; linhaId: string; nome: string },
    ) => {
      const linha = evento.currentTarget.closest<HTMLElement>("tbody[data-linha]");

      // No toque o gesto e o da rolagem; o portal e so desktop.
      if (evento.button !== 0 || evento.pointerType === "touch" || gesto.current || !linha) {
        return;
      }

      const atual: Gesto = {
        ponteiro: evento.pointerId,
        linha,
        funcaoId,
        linhaId,
        nome,
        inicio: { x: evento.clientX, y: evento.clientY },
        x: evento.clientX,
        y: evento.clientY,
        arrastando: false,
        antesDe: linhaId,
        quadro: 0,
      };

      gesto.current = atual;
      acabouDeArrastar.current = false;

      const painel = areaQueRola(tabela.current);

      /** Onde a linha cairia agora: o traco no vao, e a etiqueta no ponteiro. */
      function desenhar() {
        const linhas = linhasDaFuncao(funcaoId);
        const retangulos = linhas.map((item) => item.getBoundingClientRect());
        const destino = retangulos.findIndex((area) => atual.y < area.top + area.height / 2);
        const indice = destino < 0 ? linhas.length : destino;
        const origem = linhas.findIndex((item) => item.dataset.linha === linhaId);
        // Soltar antes ou depois de si mesma deixa tudo como esta: sem traco.
        const parada = indice === origem || indice === origem + 1;

        atual.antesDe = parada ? linhaId : (linhas[indice]?.dataset.linha ?? null);

        if (traco.current && retangulos.length > 0) {
          const area = tabela.current?.parentElement?.getBoundingClientRect();
          const topo =
            indice < linhas.length
              ? retangulos[indice].top
              : retangulos[retangulos.length - 1].bottom;

          traco.current.hidden = parada;
          traco.current.style.top = `${topo - 1}px`;
          traco.current.style.left = `${area?.left ?? 0}px`;
          traco.current.style.width = `${area?.width ?? 0}px`;
        }

        if (etiqueta.current) {
          etiqueta.current.hidden = false;
          etiqueta.current.textContent = nome;
          etiqueta.current.style.left = `${atual.x + 12}px`;
          etiqueta.current.style.top = `${atual.y + 8}px`;
        }
      }

      /** Perto da borda de cima ou de baixo a pagina anda, para alcancar o resto. */
      function rolar() {
        if (painel) {
          const area = painel.getBoundingClientRect();
          const acima = area.top + BORDA_DA_ROLAGEM - atual.y;
          const abaixo = atual.y - (area.bottom - BORDA_DA_ROLAGEM);
          const passo = acima > 0 ? -acima : abaixo > 0 ? abaixo : 0;

          if (passo !== 0) {
            painel.scrollTop += Math.max(-14, Math.min(14, passo / 4));
            desenhar();
          }
        }

        atual.quadro = requestAnimationFrame(rolar);
      }

      function aoMover(movimento: PointerEvent) {
        if (movimento.pointerId !== atual.ponteiro) {
          return;
        }

        atual.x = movimento.clientX;
        atual.y = movimento.clientY;

        if (!atual.arrastando) {
          const andou = Math.hypot(atual.x - atual.inicio.x, atual.y - atual.inicio.y);

          if (andou < FOLGA_DO_CLIQUE) {
            return;
          }

          atual.arrastando = true;
          acabouDeArrastar.current = true;
          linha?.setAttribute("data-arrastando", "");
          document.documentElement.setAttribute("data-arrastando-linha", "");
          atual.quadro = requestAnimationFrame(rolar);
        }

        movimento.preventDefault();
        desenhar();
      }

      function encerrar() {
        cancelAnimationFrame(atual.quadro);
        linha?.removeAttribute("data-arrastando");
        document.documentElement.removeAttribute("data-arrastando-linha");

        if (traco.current) {
          traco.current.hidden = true;
        }
        if (etiqueta.current) {
          etiqueta.current.hidden = true;
        }

        window.removeEventListener("pointermove", aoMover);
        window.removeEventListener("pointerup", aoSoltar);
        window.removeEventListener("pointercancel", aoCancelar);
        window.removeEventListener("blur", encerrar);
        window.removeEventListener("keydown", aoTeclar, true);
        gesto.current = null;
        desligar.current = null;
      }

      // O clique vem logo depois do `pointerup`; passado ele, o nome volta a
      // responder (o Enter do teclado tambem dispara `click`).
      function esquecerArraste() {
        setTimeout(() => {
          acabouDeArrastar.current = false;
        }, 0);
      }

      function aoSoltar(fim: PointerEvent) {
        if (fim.pointerId !== atual.ponteiro) {
          return;
        }

        const { arrastando, antesDe } = atual;

        encerrar();
        esquecerArraste();

        if (arrastando) {
          concluir(funcaoId, linhaId, nome, antesDe);
        }
      }

      function aoCancelar(fim: PointerEvent) {
        if (fim.pointerId === atual.ponteiro) {
          encerrar();
        }
      }

      // Na captura e sem propagar: o Esc aqui desiste do arraste, e nao fecha o
      // painel do dia que estiver aberto ao lado.
      function aoTeclar(tecla: KeyboardEvent) {
        if (tecla.key === "Escape" && atual.arrastando) {
          tecla.preventDefault();
          tecla.stopPropagation();
          encerrar();
          // O botao do mouse ainda esta apertado: o clique so vem ao solta-lo.
          acabouDeArrastar.current = true;
          window.addEventListener("pointerup", esquecerArraste, { once: true });
        }
      }

      window.addEventListener("pointermove", aoMover);
      window.addEventListener("pointerup", aoSoltar);
      window.addEventListener("pointercancel", aoCancelar);
      window.addEventListener("blur", encerrar);
      window.addEventListener("keydown", aoTeclar, true);
      desligar.current = encerrar;
    },
    [concluir, linhasDaFuncao],
  );

  /** Alt+↑ e Alt+↓ no nome: uma posicao por vez, com o foco indo junto. */
  const aoTeclarNoNome = useCallback(
    (
      evento: React.KeyboardEvent<HTMLElement>,
      { funcaoId, linhaId, nome }: { funcaoId: string; linhaId: string; nome: string },
    ) => {
      if (!evento.altKey || (evento.key !== "ArrowUp" && evento.key !== "ArrowDown")) {
        return;
      }

      evento.preventDefault();

      const ids = linhasDaFuncao(funcaoId).flatMap((linha) => linha.dataset.linha ?? []);
      const posicao = ids.indexOf(linhaId);
      const sobe = evento.key === "ArrowUp";

      if (sobe ? posicao <= 0 : posicao >= ids.length - 1) {
        return;
      }

      concluir(funcaoId, linhaId, nome, sobe ? ids[posicao - 1] : (ids[posicao + 2] ?? null));

      // O React move o `tbody` no DOM, e elemento movido perde o foco.
      const botao = evento.currentTarget;
      requestAnimationFrame(() => {
        botao.focus({ preventScroll: true });
        botao.scrollIntoView({ block: "nearest" });
      });
    },
    [concluir, linhasDaFuncao],
  );

  /** O `click` que o navegador dispara ao soltar um arraste nao abre a pessoa. */
  const foiArraste = useCallback(() => acabouDeArrastar.current, []);

  return { tabela, traco, etiqueta, aviso, aoApertar, aoTeclarNoNome, foiArraste };
}

/** O antepassado que rola na vertical — o painel do layout. */
function areaQueRola(elemento: HTMLElement | null) {
  // O primeiro pai e o container da rolagem horizontal da tabela.
  let atual = elemento?.parentElement?.parentElement ?? null;

  while (atual) {
    const { overflowY } = getComputedStyle(atual);

    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      atual.scrollHeight > atual.clientHeight
    ) {
      return atual;
    }

    atual = atual.parentElement;
  }

  return null;
}
