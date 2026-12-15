import type { Metadata } from "next";

import { exigirAcesso } from "@/features/auth/queries";
import { listarEmpresas } from "@/features/funcionarios/queries";
import { NovoPosto } from "@/features/postos/components/ficha-posto";

export const metadata: Metadata = {
  title: "Novo posto",
  description: "Cadastro de um posto de trabalho: código, nome e empresa.",
};

export default async function NovoPostoPage() {
  await exigirAcesso("postos");

  return <NovoPosto empresas={await listarEmpresas()} />;
}
