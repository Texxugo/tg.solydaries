import type { Metadata } from "next";
import { CalendarPlus } from "lucide-react";
import Link from "next/link";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { BuscaDaLista } from "@/components/lista/busca-da-lista";
import { ChipDeFiltro } from "@/components/lista/chip-de-filtro";
import { FaixaDaLista } from "@/components/lista/faixa-da-lista";
import { MenuDeFiltro } from "@/components/lista/menu-de-filtro";
import { Paginacao } from "@/components/lista/paginacao";
import { Button } from "@/components/ui/button";
import { exigirAcesso } from "@/features/auth/queries";
import { ListaEscalas } from "@/features/escalas/components/lista-escalas";
import { listarEscalas } from "@/features/escalas/queries";
import {
  buscaEscalasSchema,
  paginaEscalasSchema,
  situacaoEscalasSchema,
} from "@/features/escalas/schema";
import { ESCALAS_POR_PAGINA, ROTA_ESCALAS } from "@/features/escalas/types";
import { hrefDaLista } from "@/lib/url";

export const metadata: Metadata = {
  title: "Escalas",
  description: "Regras de jornada: horários, ciclo, intervalo e marcações esperadas.",
};

const ROTULOS_DA_SITUACAO = { ativas: "Ativas", inativas: "Inativas", todas: "Todas" } as const;

export default async function EscalasPage({ searchParams }: PageProps<"/escalas">) {
  // Repetida mesmo com a guarda no layout de `(portal)`: layout nao roda em toda
  // navegacao — e o layout so exige sessao, nao esta area. A DAL e memoizada,
  // entao nao custa consulta extra.
  await exigirAcesso("escalas");

  // Os parametros sao entrada do usuario como qualquer outra: passam pelo Zod
  // antes de virar filtro e de voltar para a tela.
  const parametros = await searchParams;
  const busca = buscaEscalasSchema.parse(parametros.busca);
  const situacao = situacaoEscalasSchema.parse(parametros.situacao);
  const { escalas, total, pagina, foraPelaSituacao } = await listarEscalas({
    busca,
    situacao,
    pagina: paginaEscalasSchema.parse(parametros.pagina),
  });

  // "ativas" e o padrao, e por isso nao vai na URL.
  const href = (mudancas: Record<string, string | number | null>) =>
    hrefDaLista(ROTA_ESCALAS, parametros, mudancas);
  const comSituacao = (valor: keyof typeof ROTULOS_DA_SITUACAO) =>
    href({ situacao: valor === "ativas" ? null : valor, pagina: null });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BarraDaPagina
        contagem={total}
        acoes={
          <Button asChild size="sm">
            <Link href={`${ROTA_ESCALAS}/nova`}>
              <CalendarPlus aria-hidden />
              Nova escala
            </Link>
          </Button>
        }
      />

      <FaixaDaLista
        direita={
          foraPelaSituacao > 0 && situacao !== "todas" ? (
            <Link href={comSituacao("todas")} className="hover:text-foreground">
              {foraPelaSituacao} {situacao === "ativas" ? "inativa" : "ativa"}
              {foraPelaSituacao === 1 ? "" : "s"} fora da lista
            </Link>
          ) : null
        }
      >
        <BuscaDaLista placeholder="Buscar escala" />
        {situacao !== "todas" ? (
          <ChipDeFiltro
            rotulo="Situação"
            valor={ROTULOS_DA_SITUACAO[situacao]}
            hrefSemFiltro={comSituacao("todas")}
          />
        ) : null}
        <MenuDeFiltro
          grupos={[
            {
              rotulo: "Situação",
              opcoes: (["ativas", "inativas", "todas"] as const).map((valor) => ({
                rotulo: ROTULOS_DA_SITUACAO[valor],
                href: comSituacao(valor),
                ativa: situacao === valor,
              })),
            },
          ]}
        />
      </FaixaDaLista>

      <ListaEscalas escalas={escalas} busca={busca} hrefLimpar={ROTA_ESCALAS} />

      <Paginacao
        pagina={pagina}
        porPagina={ESCALAS_POR_PAGINA}
        total={total}
        hrefAnterior={href({ pagina: pagina - 1 > 1 ? pagina - 1 : null })}
        hrefSeguinte={href({ pagina: pagina + 1 })}
      />
    </div>
  );
}
