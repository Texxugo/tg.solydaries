import "server-only";

import { db } from "@/db";
import { preenchimentoAlteracoes, preenchimentoDias } from "@/db/schema";

/**
 * A gravacao de varios dias de uma vez, so nos dias em branco: o "Preencher
 * varios dias" da grade e o preenchimento automatico (efetivo + ponto).
 *
 * `do nothing` no conflito, e nao `update`: entre a leitura da grade e esta
 * gravacao alguem pode ter preenchido um desses dias pelo modal, e o que essa
 * pessoa gravou vale mais do que o lote. So o que de fato entrou ganha linha de
 * historico — na mesma transacao, pelo mesmo motivo de `salvarDia()`.
 *
 * Devolve quantos dias entraram. Lanca se o banco falhar: quem chama decide o
 * que dizer.
 */
export async function gravarDiasEmBranco(
  novos: readonly { linhaId: string; data: string; eventoId: string }[],
  { usuarioId, automatico }: { usuarioId: string; automatico: boolean },
) {
  if (novos.length === 0) {
    return 0;
  }

  return db.transaction(async (tx) => {
    const inseridos = await tx
      .insert(preenchimentoDias)
      .values([...novos])
      .onConflictDoNothing({ target: [preenchimentoDias.linhaId, preenchimentoDias.data] })
      .returning({
        linhaId: preenchimentoDias.linhaId,
        data: preenchimentoDias.data,
        eventoId: preenchimentoDias.eventoId,
      });

    if (inseridos.length > 0) {
      await tx
        .insert(preenchimentoAlteracoes)
        .values(inseridos.map((dia) => ({ ...dia, usuarioId, automatico })));
    }

    return inseridos.length;
  });
}
