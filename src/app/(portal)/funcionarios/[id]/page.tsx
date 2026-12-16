import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { exigirAcesso } from "@/features/auth/queries";
import { hojeNoPortal } from "@/features/competencias/periodo";
import { listarEscalasAtivas } from "@/features/escalas/queries";
import { FichaFuncionario } from "@/features/funcionarios/components/ficha-funcionario";
import {
  listarAfastamentos,
  listarEmpresas,
  obterFuncionario,
} from "@/features/funcionarios/queries";
import { AREA_FUNCIONARIOS } from "@/features/funcionarios/types";

export const metadata: Metadata = {
  title: "Funcionário",
  description: "Dados da folha, jornada, contato e afastamentos.",
};

export default async function FuncionarioPage({ params }: PageProps<"/funcionarios/[id]">) {
  await exigirAcesso(AREA_FUNCIONARIOS);

  const { id } = await params;
  const [funcionario, empresas, escalasAtivas, afastamentos] = await Promise.all([
    obterFuncionario(id),
    listarEmpresas(),
    listarEscalasAtivas(),
    listarAfastamentos(id),
  ]);

  if (!funcionario) {
    notFound();
  }

  // A escala atual pode ter sido desativada depois de atribuida: ela continua
  // na lista do campo, senao ele apareceria vazio para quem ainda a segue.
  const atual = funcionario.escala;
  const escalas =
    atual && !escalasAtivas.some((escala) => escala.id === atual.escalaId)
      ? [
          ...escalasAtivas,
          {
            id: atual.escalaId,
            nome: `${atual.escalaNome} (inativa)`,
            entrada: atual.entrada,
            saida: atual.saida,
            diasCiclo: atual.diasCiclo,
            folgas: atual.folgas,
            intrajornadaMinutos: 0,
            marcacoesEsperadas: 2,
            horasExtrasMinutos: 0,
            excecoes: [],
          },
        ]
      : escalasAtivas;

  return (
    <FichaFuncionario
      funcionario={funcionario}
      empresas={empresas}
      escalas={escalas}
      afastamentos={afastamentos}
      // Do servidor: no cliente, o primeiro render poderia cair em outro dia.
      hoje={hojeNoPortal()}
    />
  );
}
