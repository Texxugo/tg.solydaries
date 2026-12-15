import type { EventoCor, EventoNatureza } from "@/db/schema";

/**
 * Aparencia e vocabulario do catalogo de eventos.
 *
 * Modulo puro de proposito (so `import type` do schema, apagado na compilacao):
 * e lido pela grade (Server Component), pelos formularios client e pela lista —
 * mesma regra de `acessos/areas.ts` e `competencias/periodo.ts`.
 *
 * As classes estao escritas por extenso, e nao montadas com template string
 * (`bg-${cor}-100`): o Tailwind varre o codigo-fonte procurando classes
 * literais, e uma classe montada em tempo de execucao simplesmente nao entra no
 * CSS — a celula sairia sem cor nenhuma, sem erro nenhum.
 */

/** Fundo, texto e borda de cada cor, no tema claro e no escuro. */
const CLASSES: Record<EventoCor, string> = {
  cinza: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  verde: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  azul: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
  ambar: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  vermelho: "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200",
  roxo: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-200",
};

/** Como cada cor se chama no formulario de cadastro. */
const ROTULOS_COR: Record<EventoCor, string> = {
  cinza: "Cinza",
  verde: "Verde",
  azul: "Azul",
  ambar: "Âmbar",
  vermelho: "Vermelho",
  roxo: "Roxo",
};

export const CORES_EVENTO = (Object.keys(CLASSES) as EventoCor[]).map((id) => ({
  id,
  rotulo: ROTULOS_COR[id],
  classes: CLASSES[id],
}));

/** Mesma lista, no formato de tupla que o `z.enum` exige. */
export const IDS_CORES = CORES_EVENTO.map((cor) => cor.id) as [EventoCor, ...EventoCor[]];

export function classesDaCor(cor: EventoCor) {
  return CLASSES[cor];
}

/**
 * O que cada natureza quer dizer, e o que ela faz com o dia na hora de somar o
 * rodape da grade. O efeito aparece na linha de secao da lista e embaixo da
 * escolha no painel, porque a natureza e o unico campo do cadastro que muda o
 * **numero** que a tela mostra depois.
 *
 * A ordem do objeto e a ordem da lista: Outro por ultimo, porque e o que menos
 * se usa e o unico que nao mexe em contagem nenhuma.
 */
const NATUREZAS: Record<EventoNatureza, { rotulo: string; efeito: string }> = {
  trabalho: { rotulo: "Trabalho", efeito: "conta como dia trabalhado" },
  folga: { rotulo: "Folga", efeito: "não entra em trabalho nem em falta" },
  falta: { rotulo: "Falta", efeito: "havia jornada e ninguém cobriu" },
  afastamento: { rotulo: "Afastamento", efeito: "férias, atestado, INSS: o dia está explicado" },
  troca: { rotulo: "Troca", efeito: "inverte o previsto do dia" },
  outro: { rotulo: "Outro", efeito: "marca o dia sem mexer em contagem nenhuma" },
};

export const NATUREZAS_EVENTO = (Object.keys(NATUREZAS) as EventoNatureza[]).map((id) => ({
  id,
  ...NATUREZAS[id],
}));

export const IDS_NATUREZAS = NATUREZAS_EVENTO.map((natureza) => natureza.id) as [
  EventoNatureza,
  ...EventoNatureza[],
];

export function rotuloDaNatureza(natureza: EventoNatureza) {
  return NATUREZAS[natureza].rotulo;
}

/**
 * O codigo como a grade o compara: sem espacos e em caixa alta.
 *
 * A comparacao ignora a caixa pelo mesmo motivo do indice `eventos_codigo_unico`
 * — quem preenche trinta e uma colunas digita "d" tanto quanto "D", e recusar a
 * minuscula seria transformar a grade num ditado.
 */
export function normalizarCodigo(codigo: string) {
  return codigo.trim().toUpperCase();
}
