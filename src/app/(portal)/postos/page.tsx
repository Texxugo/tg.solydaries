import type { Metadata } from "next";
import { Plus } from "lucide-react";
import Link from "next/link";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { BuscaDaLista } from "@/components/lista/busca-da-lista";
import { ChipDeFiltro } from "@/components/lista/chip-de-filtro";
import { FaixaDaLista } from "@/components/lista/faixa-da-lista";
import { MenuDeFiltro } from "@/components/lista/menu-de-filtro";
import { Button } from "@/components/ui/button";
import { exigirAcesso } from "@/features/auth/queries";
import { ListaPostos } from "@/features/postos/components/lista-postos";
import { listarPostos } from "@/features/postos/queries";
import {
  buscaPostosSchema,
  SITUACOES_DOS_POSTOS,
  situacaoPostosSchema,
} from "@/features/postos/schema";
import { ROTA_POSTOS } from "@/features/postos/types";
import { hrefDaLista } from "@/lib/url";

export const metadata: Metadata = {
  title: "Postos de trabalho",
  description: "Os postos e as funções que a escala de cada competência precisa cobrir.",
};

const ROTULOS_DA_SITUACAO = { ativos: "Ativos", inativos: "Inativos", todos: "Todos" } as const;

export default async function PostosPage({ searchParams }: PageProps<"/postos">) {
  // Repetida mesmo com a guarda no layout de `(portal)`: layout nao roda em toda
  // navegacao — e o layout so exige sessao, nao esta area.
  await exigirAcesso("postos");

  const parametros = await searchParams;
  const busca = buscaPostosSchema.parse(parametros.busca);
  const situacao = situacaoPostosSchema.parse(parametros.situacao);
  const { postos, foraPelaSituacao } = await listarPostos({ busca, situacao });

  // "ativos" e o padrao, e por isso nao vai na URL.
  const comSituacao = (valor: (typeof SITUACOES_DOS_POSTOS)[number]) =>
    hrefDaLista(ROTA_POSTOS, parametros, { situacao: valor === "ativos" ? null : valor });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BarraDaPagina
        contagem={postos.length}
        acoes={
          <Button asChild size="sm">
            <Link href={`${ROTA_POSTOS}/novo`}>
              <Plus aria-hidden />
              Novo posto
            </Link>
          </Button>
        }
      />

      <FaixaDaLista
        direita={
          foraPelaSituacao > 0 && situacao !== "todos" ? (
            <Link href={comSituacao("todos")} className="hover:text-foreground">
              {foraPelaSituacao} {situacao === "ativos" ? "inativo" : "ativo"}
              {foraPelaSituacao === 1 ? "" : "s"} fora da lista
            </Link>
          ) : null
        }
      >
        <BuscaDaLista placeholder="Buscar posto ou função" />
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
              opcoes: SITUACOES_DOS_POSTOS.map((valor) => ({
                rotulo: ROTULOS_DA_SITUACAO[valor],
                href: comSituacao(valor),
                ativa: situacao === valor,
              })),
            },
          ]}
        />
      </FaixaDaLista>

      <ListaPostos postos={postos} busca={busca} hrefLimpar={ROTA_POSTOS} />
    </div>
  );
}
