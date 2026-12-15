import type { Metadata } from "next";

import { exigirAcesso } from "@/features/auth/queries";
import { CatalogoEfetivo } from "@/features/efetivos/components/catalogo-efetivo";
import { listarLocais, listarTiposDeExcecao } from "@/features/efetivos/queries";
import { AREA_EFETIVOS } from "@/features/efetivos/types";

export const metadata: Metadata = {
  title: "Locais e tipos de exceção",
  description: "Os locais e os tipos de exceção que o lançamento de efetivo oferece.",
};

/**
 * Os dois catalogos lado a lado, sem abas nem cartoes: sao pequenos, cabem
 * inteiros, e so alimentam as listas do lancamento de efetivo.
 */
export default async function CadastrosDoEfetivoPage() {
  // Repetida mesmo com o layout: layout nao roda em toda navegacao, e so exige
  // sessao, nao esta area.
  await exigirAcesso(AREA_EFETIVOS);

  const [locais, tipos] = await Promise.all([listarLocais(), listarTiposDeExcecao()]);

  return (
    <div className="mx-auto flex w-full max-w-[960px] items-start gap-10 px-6 pt-24 pb-16">
      <CatalogoEfetivo catalogo="locais" itens={locais} />
      <CatalogoEfetivo catalogo="tipos" itens={tipos} />
    </div>
  );
}
