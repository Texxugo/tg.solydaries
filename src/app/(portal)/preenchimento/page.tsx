import type { Metadata } from "next";
import { CalendarOff } from "lucide-react";
import Link from "next/link";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { EstadoVazio } from "@/components/estado-vazio";
import { BuscaDaLista } from "@/components/lista/busca-da-lista";
import { FaixaDaLista } from "@/components/lista/faixa-da-lista";
import { exigirAcesso } from "@/features/auth/queries";
import { hojeNoPortal } from "@/features/competencias/periodo";
import { competenciaEmVigor } from "@/features/competencias/queries";
import { normalizarBusca } from "@/lib/busca";
import { buscaPostosSchema } from "@/features/postos/schema";
import { listarPostosDaGrade } from "@/features/postos/queries";
import { AcoesDaListaDaGrade } from "@/features/preenchimento/components/acoes-da-lista-da-grade";
import { ListaPostosDaGrade } from "@/features/preenchimento/components/lista-postos-da-grade";
import { progressoDosPostos } from "@/features/preenchimento/queries";
import { AREA_PREENCHIMENTO, ROTA_PREENCHIMENTO } from "@/features/preenchimento/types";

export const metadata: Metadata = {
  title: "Escala dos postos",
  description: "A escala da competencia, um posto por grade, dia a dia.",
};

export default async function PreenchimentoPage({ searchParams }: PageProps<"/preenchimento">) {
  // Repetida mesmo com a guarda no layout de `(portal)`: layout nao roda em toda
  // navegacao — e o layout so exige sessao, nao esta area.
  await exigirAcesso(AREA_PREENCHIMENTO);

  const busca = buscaPostosSchema.parse((await searchParams).busca);
  const [vigor, todos, progresso] = await Promise.all([
    competenciaEmVigor(),
    listarPostosDaGrade(),
    progressoDosPostos(hojeNoPortal()),
  ]);

  // A lista e a operacao inteira (dezenas de postos): a busca recorta em
  // memoria, sem consulta a mais.
  const termo = normalizarBusca(busca);
  const postos = termo
    ? todos.filter((posto) =>
        normalizarBusca(
          [posto.codigo, posto.nome, ...posto.funcoes.map((funcao) => funcao.nome)].join(" "),
        ).includes(termo),
      )
    : todos;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BarraDaPagina contagem={postos.length} acoes={<AcoesDaListaDaGrade />} />

      {vigor ? (
        <>
          <FaixaDaLista>
            <BuscaDaLista placeholder="Buscar posto ou função" />
          </FaixaDaLista>

          <ListaPostosDaGrade
            postos={postos}
            progresso={progresso?.porPosto ?? new Map()}
            busca={busca}
            hrefLimpar={ROTA_PREENCHIMENTO}
          />
        </>
      ) : (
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
      )}
    </div>
  );
}
