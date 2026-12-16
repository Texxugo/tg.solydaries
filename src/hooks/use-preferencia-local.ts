import { useCallback, useSyncExternalStore } from "react";

const EVENTO = "preferencia-local";

function assinar(aoMudar: () => void) {
  // `storage` so chega das outras abas; a propria aba avisa pelo evento local.
  window.addEventListener("storage", aoMudar);
  window.addEventListener(EVENTO, aoMudar);

  return () => {
    window.removeEventListener("storage", aoMudar);
    window.removeEventListener(EVENTO, aoMudar);
  };
}

/**
 * Uma preferencia booleana da tela (faixa recolhida, por exemplo), guardada no
 * `localStorage` como o tema: e do aparelho, e nao da conta.
 *
 * Lida com `useSyncExternalStore`, e no servidor vale o `padrao`: a hidratacao
 * sai igual ao HTML e a preferencia aparece logo depois — sem efeito com
 * `setState`, que o `react-hooks` reprova.
 */
export function usePreferenciaLocal(chave: string, padrao: boolean) {
  const lido = useSyncExternalStore(
    assinar,
    () => window.localStorage.getItem(chave),
    () => null,
  );
  const valor = lido === null ? padrao : lido === "1";

  const definir = useCallback(
    (novo: boolean) => {
      window.localStorage.setItem(chave, novo ? "1" : "0");
      window.dispatchEvent(new Event(EVENTO));
    },
    [chave],
  );

  return [valor, definir] as const;
}
