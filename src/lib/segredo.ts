import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Compara o segredo recebido numa URL ou header com o configurado, em tempo
 * constante: os digests tem sempre o mesmo tamanho, e o tempo da comparacao
 * nao diz quantos caracteres batem. Usado pelo webhook da Z-API e pelo job de
 * extracao do efetivo.
 */
export function segredoConfere(recebido: string | null, esperado: string) {
  if (!recebido) {
    return false;
  }

  const a = createHash("sha256").update(recebido).digest();
  const b = createHash("sha256").update(esperado).digest();

  return timingSafeEqual(a, b);
}
