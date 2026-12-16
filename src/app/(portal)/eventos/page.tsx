import type { Metadata } from "next";
import Link from "next/link";

import { ChipDeFiltro } from "@/components/lista/chip-de-filtro";
import { FaixaDaLista } from "@/components/lista/faixa-da-lista";
import { MenuDeFiltro } from "@/components/lista/menu-de-filtro";
import { exigirAcesso } from "@/features/auth/queries";
import { ListaEventos } from "@/features/eventos/components/lista-eventos";
import { listarEventos } from "@/features/eventos/queries";
import { SITUACOES_DOS_EVENTOS, situacaoEventosSchema } from "@/features/eventos/schema";
import { ROTA_EVENTOS } from "@/features/eventos/types";
import { hrefDaLista } from "@/lib/url";

export const metadata: Metadata = {
  title: "Eventos",
  description: "As siglas que a grade de preenchimento aceita em cada dia.",
};

const ROTULOS_DA_SITUACAO = { ativos: "Ativos", inativos: "Inativos", todos: "Todos" } as const;

export default async function EventosPage({ searchParams }: PageProps<"/eventos">) {
  // Repetida mesmo com a guarda no layout de `(portal)`: layout nao roda em toda
  // navegacao — e o layout so exige sessao, nao esta area.
  await exigirAcesso("eventos");

  const parametros = await searchParams;
  const situacao = situacaoEventosSchema.parse(parametros.situacao);
  const { eventos, foraPelaSituacao, padroes } = await listarEventos(situacao);

  // "ativos" e o padrao, e por isso nao vai na URL.
  const comSituacao = (valor: (typeof SITUACOES_DOS_EVENTOS)[number]) =>
    hrefDaLista(ROTA_EVENTOS, parametros, { situacao: valor === "ativos" ? null : valor });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FaixaDaLista
        direita={
          foraPelaSituacao > 0 && situacao !== "todos" ? (
            <Link href={comSituacao("todos")} className="hover:text-foreground">
              {foraPelaSituacao} {situacao === "ativos" ? "inativo" : "ativo"}
              {foraPelaSituacao === 1 ? "" : "s"}
            </Link>
          ) : null
        }
      >
        {situacao !== "todos" ? (
          <ChipDeFiltro
            rotulo="Situação"
            valor={ROTULOS_DA_SITUACAO[situacao]}
            hrefSemFiltro={comSituacao("todos")}
          />
        ) : null}
        <MenuDeFiltro
          grupos={[
            {
              rotulo: "Situação",
              opcoes: SITUACOES_DOS_EVENTOS.map((valor) => ({
                rotulo: ROTULOS_DA_SITUACAO[valor],
                href: comSituacao(valor),
                ativa: situacao === valor,
              })),
            },
          ]}
        />
      </FaixaDaLista>

      <ListaEventos eventos={eventos} padroes={padroes} semRecorte={situacao === "todos"} />
    </div>
  );
}
