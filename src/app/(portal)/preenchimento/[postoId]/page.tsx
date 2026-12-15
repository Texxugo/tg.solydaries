import type { Metadata } from "next";
import { CalendarOff, LayoutList } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { EstadoVazio } from "@/components/estado-vazio";
import { exigirAcesso } from "@/features/auth/queries";
import { hojeNoPortal } from "@/features/competencias/periodo";
import { competenciaEmVigor } from "@/features/competencias/queries";
import { listarEventosAtivos } from "@/features/eventos/queries";
import { listarBlocos, listarPostosDaGrade } from "@/features/postos/queries";
import { GradePosto } from "@/features/preenchimento/components/grade-posto";
import { planejarPeloEfetivoEPonto } from "@/features/preenchimento/efetivo-e-ponto";
import { listarDisponiveis, listarFreelancers, obterGrade } from "@/features/preenchimento/queries";
import { diaDaUrlSchema } from "@/features/preenchimento/schema";
import { AREA_PREENCHIMENTO } from "@/features/preenchimento/types";

export const metadata: Metadata = {
  title: "Grade do posto",
  description: "Os dias da competencia para um posto inteiro: previsto e realizado, por funcao.",
};

export default async function GradeDoPostoPage({
  params,
  searchParams,
}: PageProps<"/preenchimento/[postoId]">) {
  await exigirAcesso(AREA_PREENCHIMENTO);

  const { postoId } = await params;

  // `?dia=<linha>:<data>` abre a tela com aquele dia no painel — e assim que
  // "Abrir na grade" dos dias sinalizados chega direto no dia. Valor torto e
  // so "nenhum dia aberto".
  const diaInicial = diaDaUrlSchema.catch(null).parse((await searchParams).dia);

  /*
    Uma leitura so para a grade e para o cabecalho: `obterGrade()` ja faz o join
    com `postos`, e uma consulta a parte para o codigo e o nome seria paga de
    novo a cada `refresh()`.

    `disponiveis` e `freelancers` sao so do "+ Incluir pessoa". O painel do dia
    nao recebe pessoa nenhuma: o campo "quem cobriu" pergunta ao servidor
    conforme se digita (`CampoPessoa`).
  */
  const [vigor, grade, eventos, disponiveis, freelancers, blocos, postos] = await Promise.all([
    competenciaEmVigor(),
    obterGrade(postoId),
    listarEventosAtivos(),
    listarDisponiveis(),
    listarFreelancers(),
    listarBlocos(),
    listarPostosDaGrade(),
  ]);

  if (!grade) {
    notFound();
  }

  const { posto } = grade;

  if (!vigor || grade.grupos.length === 0) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <BarraDaPagina trilha={[posto.codigo]} />
        {!vigor ? (
          <EstadoVazio
            icone={CalendarOff}
            titulo="Nenhuma competência aberta"
            motivo="A grade mostra os dias da competência em vigor."
            acao={
              <Link href="/competencias" className="text-primary hover:underline">
                Abrir competência
              </Link>
            }
          />
        ) : (
          <EstadoVazio
            icone={LayoutList}
            titulo="Este posto não tem função ativa"
            motivo="É a função que vira faixa da grade, com o ciclo do previsto."
            acao={
              <Link href={`/postos/${posto.id}`} className="text-primary hover:underline">
                Abrir o posto
              </Link>
            }
          />
        )}
      </div>
    );
  }

  // O plano do preenchimento automatico so deste posto, com a grade ja lida:
  // e dele que sai o motivo de cada dia "a decidir".
  const plano = await planejarPeloEfetivoEPonto({ postoIds: [posto.id], grade });

  // Os vizinhos na lista de postos, para o ‹ › da barra.
  const posicao = postos.findIndex((item) => item.id === posto.id);
  const vizinho = (indice: number) =>
    postos[indice] ? { id: postos[indice].id, codigo: postos[indice].codigo } : null;

  return (
    <div className="w-full min-w-0 space-y-3 px-6 pt-6 pb-10">
      <GradePosto
        grade={grade}
        eventos={eventos}
        blocos={blocos}
        hoje={hojeNoPortal()}
        diaInicial={diaInicial}
        competenciaId={vigor.competencia.id}
        vizinhos={{
          anterior: posicao > 0 ? vizinho(posicao - 1) : null,
          seguinte: posicao >= 0 ? vizinho(posicao + 1) : null,
        }}
        disponiveis={disponiveis}
        freelancers={freelancers}
        pendencias={plano?.pendencias ?? []}
      />
    </div>
  );
}
