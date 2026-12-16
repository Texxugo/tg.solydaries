/**
 * Horas como se digita e se le no portal: `H:MM`, sem decimal. Modulo puro —
 * usado pelo apontamento, pela escala e por quem mais tiver campo de horas.
 */

/**
 * Horas digitadas -> minutos. Aceita `12:30`, `0:45` e horas inteiras (`12`);
 * vazio e zero. `null` para o que nao e hora.
 *
 * **Nao aceita decimal** ("1,5", "1.30") de proposito: na folha "1,30" e lido
 * ora como uma hora e meia, ora como uma hora e trinta, e escolher uma das duas
 * gravaria a outra para metade de quem digita. Com dois pontos nao ha duvida.
 */
export function lerHoras(texto: string): number | null {
  const valor = texto.trim();

  if (valor === "") {
    return 0;
  }

  const partes = /^(\d{1,3})(?::([0-5]\d))?$/.exec(valor);

  if (!partes) {
    return null;
  }

  return Number(partes[1]) * 60 + Number(partes[2] ?? "0");
}

/** Minutos -> o que o campo mostra (`12:30`). Zero e campo vazio, e nao `0:00`. */
export function horasParaCampo(minutos: number) {
  if (minutos === 0) {
    return "";
  }

  return `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, "0")}`;
}

/** Minutos -> `8:48` para leitura, com `0:00` no zero (ao contrario do campo). */
export function formatarHoras(minutos: number) {
  const sinal = minutos < 0 ? "-" : "";
  const absoluto = Math.abs(minutos);

  return `${sinal}${Math.floor(absoluto / 60)}:${String(absoluto % 60).padStart(2, "0")}`;
}
