import { sql, type SQL } from "drizzle-orm";

import { mensagensEfetivo } from "@/db/schema";
import { FUSO_DO_PORTAL } from "@/features/competencias/periodo";

/**
 * O instante das mensagens dos grupos, lido no fuso do portal: as telas da
 * coleta, da extracao e da revisao formatam no servidor (o cliente nao
 * reformata), e o job e a lista do grupo recortam "o dia" do mesmo jeito.
 */

const formatoDoInstante = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_DO_PORTAL,
  dateStyle: "short",
  timeStyle: "short",
});

const formatoCurto = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_DO_PORTAL,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const formatoDaHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_DO_PORTAL,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "10/12/2026, 07:12". */
export function formatarInstante(instante: Date) {
  return formatoDoInstante.format(instante);
}

/** "10/12 07:12". */
export function formatarInstanteCurto(instante: Date) {
  return formatoCurto.format(instante).replace(",", "");
}

/** "07:12". */
export function formatarHoraDoInstante(instante: Date) {
  return formatoDaHora.format(instante);
}

/**
 * Mensagem enviada no dia `data`, no fuso do portal. Comparar `enviada_em` com
 * os dois limites usa o indice `(grupo, enviada_em)`, que um
 * `(enviada_em at time zone ...)::date = ...` nao usaria.
 */
export function enviadaNoDia(data: string): SQL {
  return sql`${mensagensEfetivo.enviadaEm} >= (${data}::date)::timestamp at time zone ${FUSO_DO_PORTAL}
    and ${mensagensEfetivo.enviadaEm} < (${data}::date + 1)::timestamp at time zone ${FUSO_DO_PORTAL}`;
}
