import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";

import { exigirAcesso } from "@/features/auth/queries";
import {
  diaAnterior,
  diaDaSemana,
  diaSeguinte,
  formatarData,
  hojeNoPortal,
} from "@/features/competencias/periodo";
import { AcoesDoGrupo } from "@/features/efetivos/coleta/components/acoes-do-grupo";
import { LinhaDoTempo } from "@/features/efetivos/coleta/components/linha-do-tempo";
import { obterDiaDoGrupo, obterGrupoMonitorado } from "@/features/efetivos/coleta/queries";
import { diaDoGrupoSchema } from "@/features/efetivos/coleta/schema";
import { hrefDoDiaDoGrupo } from "@/features/efetivos/coleta/types";
import { ExtracaoDoDia } from "@/features/efetivos/extracao/components/extracao-do-dia";
import { extracaoLigada } from "@/features/efetivos/extracao/extrair";
import { listarExtracoesDoDia } from "@/features/efetivos/extracao/queries";
import { AREA_EFETIVOS } from "@/features/efetivos/types";
import { listarPostosAtivos } from "@/features/postos/queries";

export const metadata: Metadata = {
  title: "Grupo de WhatsApp",
  description: "As mensagens de um dia do grupo e o que a extração entendeu delas.",
};

/**
 * Um dia do grupo, sem abas: as mensagens a esquerda e a extracao do dia a
 * direita. `?dia=` e a navegacao; sem ele, e hoje.
 */
export default async function DiaDoGrupoPage({
  params,
  searchParams,
}: PageProps<"/efetivos/grupos/[id]">) {
  await exigirAcesso(AREA_EFETIVOS);

  const id = z.uuid().safeParse((await params).id);

  if (!id.success) {
    notFound();
  }

  const grupo = await obterGrupoMonitorado(id.data);

  if (!grupo) {
    notFound();
  }

  const hoje = hojeNoPortal();
  // Dia de amanha nao tem mensagem; data torta e hoje.
  const pedido = diaDoGrupoSchema.parse((await searchParams).dia);
  const dia = pedido && pedido <= hoje ? pedido : hoje;

  const [doDia, extracoes, postosAtivos] = await Promise.all([
    obterDiaDoGrupo(grupo.id, dia),
    listarExtracoesDoDia(grupo.id, dia),
    listarPostosAtivos(),
  ]);

  // Os ativos, mais o posto ja gravado no grupo e desativado depois: a edicao
  // precisa encontra-lo na lista.
  const postos =
    grupo.posto && !postosAtivos.some((posto) => posto.id === grupo.posto?.id)
      ? [...postosAtivos, grupo.posto]
      : postosAtivos;

  const rotuloDoDia = `${diaDaSemana(dia)} ${formatarData(dia).slice(0, 5)}${dia === hoje ? " · hoje" : ""}`;

  return (
    <>
      <AcoesDoGrupo
        grupo={grupo}
        postos={postos}
        dia={dia}
        rotuloDoDia={rotuloDoDia}
        hrefAnterior={hrefDoDiaDoGrupo(grupo.id, diaAnterior(dia), hoje)}
        hrefSeguinte={dia < hoje ? hrefDoDiaDoGrupo(grupo.id, diaSeguinte(dia), hoje) : null}
        extracaoLigada={extracaoLigada()}
      />

      <div className="mx-auto flex w-full max-w-[1120px] items-start gap-8 px-6 pt-8 pb-16">
        <section aria-label="Mensagens do dia" className="min-w-0 flex-1">
          <h2 className="text-muted-foreground mb-4">
            {doDia.mensagens.length === 1 ? "1 mensagem" : `${doDia.mensagens.length} mensagens`}
          </h2>
          <LinhaDoTempo mensagens={doDia.mensagens} />
        </section>

        <ExtracaoDoDia
          grupoId={grupo.id}
          dia={dia}
          leitura={doDia.leitura}
          prontoAs={doDia.prontoAs}
          extracoes={extracoes}
          ligada={extracaoLigada()}
        />
      </div>
    </>
  );
}
