// Resolvedor de modulos para rodar o codigo de `src/` no Node puro:
// - `@/x` vira `src/x` (o alias do tsconfig);
// - import sem extensao (`./prompt`) acha o `.ts`, o `.tsx` ou o `index.ts`.
// O resto (pacotes do node_modules) segue o caminho normal.
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = new URL("../../src/", import.meta.url);
const EXTENSOES = ["", ".ts", ".tsx", "/index.ts", "/index.tsx"];

function arquivo(base) {
  for (const extensao of EXTENSOES) {
    const caminho = base + extensao;

    if (existsSync(caminho) && statSync(caminho).isFile()) {
      return pathToFileURL(caminho).href;
    }
  }

  return null;
}

export async function resolve(especificador, contexto, proximo) {
  if (especificador.startsWith("@/")) {
    const url = arquivo(fileURLToPath(new URL(especificador.slice(2), SRC)));

    if (url) {
      return { url, shortCircuit: true };
    }
  }

  const relativo = especificador.startsWith("./") || especificador.startsWith("../");

  if (
    relativo &&
    contexto.parentURL?.startsWith("file:") &&
    !/\.[cm]?[jt]sx?$/.test(especificador)
  ) {
    const url = arquivo(fileURLToPath(new URL(especificador, contexto.parentURL)));

    if (url) {
      return { url, shortCircuit: true };
    }
  }

  return proximo(especificador, contexto);
}
