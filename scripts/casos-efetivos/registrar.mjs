// Registra o resolvedor dos imports do portal para scripts que rodam no Node
// puro (sem o bundler do Next). Usado por `npm run efetivos:casos`.
import { register } from "node:module";

register("./resolver.mjs", import.meta.url);
