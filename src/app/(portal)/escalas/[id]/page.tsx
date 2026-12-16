import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { exigirAcesso } from "@/features/auth/queries";
import { FormularioEscala } from "@/features/escalas/components/formulario-escala";
import { obterEscala } from "@/features/escalas/queries";

export const metadata: Metadata = {
  title: "Escala",
  description: "Horários, ciclo de trabalho, intervalo, extras previstas e marcações esperadas.",
};

export default async function EditarEscalaPage({ params }: PageProps<"/escalas/[id]">) {
  await exigirAcesso("escalas");

  const { id } = await params;
  const escala = await obterEscala(id);

  if (!escala) {
    notFound();
  }

  // A `key` remonta o formulario quando a escala gravada muda (depois de
  // salvar ou reativar): campos controlados nao releem a prop sozinhos.
  return <FormularioEscala key={JSON.stringify(escala)} escala={escala} />;
}
