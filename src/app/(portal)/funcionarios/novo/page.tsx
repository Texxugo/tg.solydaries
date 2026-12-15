import type { Metadata } from "next";

import { exigirAcesso } from "@/features/auth/queries";
import { hojeNoPortal } from "@/features/competencias/periodo";
import { listarEscalasAtivas } from "@/features/escalas/queries";
import { NovoFuncionario } from "@/features/funcionarios/components/ficha-funcionario";
import { listarEmpresas } from "@/features/funcionarios/queries";
import { AREA_FUNCIONARIOS } from "@/features/funcionarios/types";

export const metadata: Metadata = {
  title: "Novo funcionário",
  description: "Cadastro manual de um funcionário, com escala e início de ciclo.",
};

export default async function NovoFuncionarioPage() {
  await exigirAcesso(AREA_FUNCIONARIOS);

  const [empresas, escalas] = await Promise.all([listarEmpresas(), listarEscalasAtivas()]);

  return <NovoFuncionario empresas={empresas} escalas={escalas} hoje={hojeNoPortal()} />;
}
