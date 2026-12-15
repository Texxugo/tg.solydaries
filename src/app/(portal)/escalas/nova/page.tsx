import type { Metadata } from "next";

import { exigirAcesso } from "@/features/auth/queries";
import { FormularioEscala } from "@/features/escalas/components/formulario-escala";

export const metadata: Metadata = {
  title: "Nova escala",
  description: "Cadastro da regra de jornada: horários, ciclo, intervalo e marcações.",
};

export default async function NovaEscalaPage() {
  await exigirAcesso("escalas");

  return <FormularioEscala escala={null} />;
}
