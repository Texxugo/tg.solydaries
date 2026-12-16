import type { Metadata } from "next";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { exigirAcesso } from "@/features/auth/queries";
import { FilaDeRevisao } from "@/features/efetivos/revisao/components/fila-de-revisao";
import { listarFila } from "@/features/efetivos/revisao/queries";
import { filtrosDaFilaSchema } from "@/features/efetivos/revisao/schema";
import { AREA_EFETIVOS } from "@/features/efetivos/types";

export const metadata: Metadata = {
  title: "Revisão do efetivo",
  description: "Os relatórios lidos dos grupos do WhatsApp, a confirmar.",
};

export default async function RevisaoPage({ searchParams }: PageProps<"/efetivos/revisao">) {
  await exigirAcesso(AREA_EFETIVOS);

  // Status e pagina sao entrada do usuario: valor torto e o padrao.
  const filtros = filtrosDaFilaSchema.parse(await searchParams);
  const pagina = await listarFila(filtros);

  return (
    <>
      <BarraDaPagina contagem={pagina.total} />
      <FilaDeRevisao status={filtros.status} pagina={pagina} />
    </>
  );
}
