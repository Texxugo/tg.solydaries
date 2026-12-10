import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { exigirAcesso } from "@/features/auth/queries";
import { FilaDeRevisao } from "@/features/efetivos/revisao/components/fila-de-revisao";
import { listarFila } from "@/features/efetivos/revisao/queries";
import { filtrosDaFilaSchema } from "@/features/efetivos/revisao/schema";
import { AREA_EFETIVOS, ROTA_EFETIVOS } from "@/features/efetivos/types";

export const metadata: Metadata = {
  title: "Revisao do efetivo",
  description: "Os relatorios lidos dos grupos do WhatsApp, a confirmar.",
};

export default async function RevisaoPage({ searchParams }: PageProps<"/efetivos/revisao">) {
  await exigirAcesso(AREA_EFETIVOS);

  // Status e pagina sao entrada do usuario: valor torto e o padrao.
  const filtros = filtrosDaFilaSchema.parse(await searchParams);
  const pagina = await listarFila(filtros);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-6 py-10">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={ROTA_EFETIVOS}>
            <ArrowLeft aria-hidden />
            Voltar para o lancamento
          </Link>
        </Button>
      </div>

      <h1 className="text-2xl font-semibold tracking-tight">Revisao do efetivo</h1>

      <FilaDeRevisao status={filtros.status} pagina={pagina} />
    </div>
  );
}
