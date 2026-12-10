import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { exigirAcesso } from "@/features/auth/queries";
import { PainelDeGrupos } from "@/features/efetivos/coleta/components/painel-de-grupos";
import {
  listarGruposMonitorados,
  listarGruposNaoCadastrados,
} from "@/features/efetivos/coleta/queries";
import { AREA_EFETIVOS, ROTA_EFETIVOS } from "@/features/efetivos/types";
import { listarPostosAtivos } from "@/features/postos/queries";

export const metadata: Metadata = {
  title: "Grupos do WhatsApp",
  description: "Os grupos em que os lideres mandam o efetivo do dia.",
};

export default async function GruposDoEfetivoPage({ searchParams }: PageProps<"/efetivos/grupos">) {
  // Repetida mesmo com o layout: layout nao roda em toda navegacao, e so exige
  // sessao, nao esta area.
  await exigirAcesso(AREA_EFETIVOS);

  const mostrarOcultos = (await searchParams).ocultos === "1";

  const [monitorados, naoCadastrados, postosAtivos] = await Promise.all([
    listarGruposMonitorados(),
    listarGruposNaoCadastrados(mostrarOcultos),
    listarPostosAtivos(),
  ]);

  // Os ativos, mais o posto ja gravado num grupo e desativado depois: a edicao
  // daquele grupo precisa encontra-lo na lista.
  const postos = [...postosAtivos];
  for (const grupo of monitorados) {
    if (grupo.posto && !postos.some((posto) => posto.id === grupo.posto?.id)) {
      postos.push(grupo.posto);
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-6 py-10">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={ROTA_EFETIVOS}>
            <ArrowLeft aria-hidden />
            Voltar para o lancamento
          </Link>
        </Button>
      </div>

      <h1 className="text-2xl font-semibold tracking-tight">Grupos do WhatsApp</h1>

      <PainelDeGrupos
        monitorados={monitorados}
        naoCadastrados={naoCadastrados.grupos}
        ocultos={naoCadastrados.ocultos}
        mostrandoOcultos={mostrarOcultos}
        postos={postos}
      />
    </div>
  );
}
