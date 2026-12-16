import type { Metadata } from "next";
import Link from "next/link";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { BuscaDaLista } from "@/components/lista/busca-da-lista";
import { ChipDeFiltro } from "@/components/lista/chip-de-filtro";
import { FaixaDaLista } from "@/components/lista/faixa-da-lista";
import { MenuDeFiltro } from "@/components/lista/menu-de-filtro";
import { Paginacao } from "@/components/lista/paginacao";
import { exigirAcesso } from "@/features/auth/queries";
import { hojeNoPortal } from "@/features/competencias/periodo";
import { listarEscalasAtivas } from "@/features/escalas/queries";
import { AcoesDaLista } from "@/features/funcionarios/components/acoes-da-lista";
import { ListaFuncionarios } from "@/features/funcionarios/components/lista-funcionarios";
import {
  listarEmpresas,
  listarFuncionarios,
  situacoesNoCadastro,
} from "@/features/funcionarios/queries";
import {
  buscaFuncionariosSchema,
  filtroCadastroSchema,
  filtroEmpresaSchema,
  filtroEscalaSchema,
  filtroSituacaoSchema,
  paginaFuncionariosSchema,
} from "@/features/funcionarios/schema";
import { rotuloDaSituacao } from "@/features/funcionarios/situacoes";
import {
  AREA_FUNCIONARIOS,
  FUNCIONARIOS_POR_PAGINA,
  ROTA_FUNCIONARIOS,
  type CadastroDaLista,
  type FiltrosDeFuncionarios,
} from "@/features/funcionarios/types";
import { nomeParaExibir } from "@/lib/nome";
import { hrefDaLista } from "@/lib/url";

export const metadata: Metadata = {
  title: "Funcionários",
  description: "Cadastro de funcionários, escala de cada um e importação da folha.",
};

const ROTULOS_DO_CADASTRO: Record<CadastroDaLista, string> = {
  ativos: "Ativos",
  inativos: "Inativos",
  todos: "Todos",
};

export default async function FuncionariosPage({ searchParams }: PageProps<"/funcionarios">) {
  await exigirAcesso(AREA_FUNCIONARIOS);

  const parametros = await searchParams;
  // `?pendentes=1` e o link antigo da fila "sem escala"; vale como `?escala=sem`.
  const escalaPedida = parametros.escala ?? (parametros.pendentes ? "sem" : undefined);
  const filtros: FiltrosDeFuncionarios = {
    busca: buscaFuncionariosSchema.parse(parametros.busca),
    cadastro: filtroCadastroSchema.parse(parametros.cadastro),
    empresaId: filtroEmpresaSchema.parse(parametros.empresa),
    situacao: filtroSituacaoSchema.parse(parametros.situacao),
    escala: filtroEscalaSchema.parse(escalaPedida),
    pagina: paginaFuncionariosSchema.parse(parametros.pagina),
  };

  const [pagina, empresas, escalas, situacoes] = await Promise.all([
    listarFuncionarios(filtros),
    listarEmpresas(),
    listarEscalasAtivas(),
    situacoesNoCadastro(),
  ]);

  const atuais = { ...parametros, pendentes: undefined, escala: escalaPedida };
  const href = (mudancas: Record<string, string | number | null>) =>
    hrefDaLista(ROTA_FUNCIONARIOS, atuais, { pendentes: null, pagina: null, ...mudancas });

  const empresa = empresas.find((atual) => atual.id === filtros.empresaId);
  const rotuloDaEscala =
    filtros.escala === "sem"
      ? "Sem escala"
      : (escalas.find((atual) => atual.id === filtros.escala)?.nome ?? "Escala inativa");
  const filtrada =
    filtros.busca !== "" ||
    filtros.cadastro !== "ativos" ||
    filtros.empresaId !== null ||
    filtros.situacao !== null ||
    filtros.escala !== null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <BarraDaPagina contagem={pagina.total} acoes={<AcoesDaLista />} />

      <FaixaDaLista
        direita={
          pagina.semEscala > 0 && filtros.escala !== "sem" ? (
            <Link
              href={href({ escala: "sem", cadastro: null })}
              className="text-aviso hover:underline"
            >
              {pagina.semEscala} sem escala
            </Link>
          ) : null
        }
      >
        <BuscaDaLista placeholder="Buscar funcionário" />
        {filtros.cadastro !== "todos" ? (
          <ChipDeFiltro
            rotulo="Cadastro"
            valor={ROTULOS_DO_CADASTRO[filtros.cadastro]}
            hrefSemFiltro={href({ cadastro: "todos" })}
          />
        ) : null}
        {empresa ? (
          <ChipDeFiltro
            rotulo="Empresa"
            valor={nomeParaExibir(empresa.nome)}
            hrefSemFiltro={href({ empresa: null })}
          />
        ) : null}
        {filtros.situacao !== null ? (
          <ChipDeFiltro
            rotulo="Situação"
            valor={rotuloDaSituacao(filtros.situacao)}
            hrefSemFiltro={href({ situacao: null })}
          />
        ) : null}
        {filtros.escala ? (
          <ChipDeFiltro
            rotulo="Escala"
            valor={rotuloDaEscala}
            hrefSemFiltro={href({ escala: null })}
          />
        ) : null}
        <MenuDeFiltro
          grupos={[
            {
              rotulo: "Cadastro",
              opcoes: (["ativos", "inativos", "todos"] as const).map((valor) => ({
                rotulo: ROTULOS_DO_CADASTRO[valor],
                href: href({ cadastro: valor === "ativos" ? null : valor }),
                ativa: filtros.cadastro === valor,
              })),
            },
            {
              rotulo: "Empresa",
              opcoes: empresas.map((atual) => ({
                rotulo: nomeParaExibir(atual.nome),
                href: href({ empresa: atual.id }),
                ativa: filtros.empresaId === atual.id,
              })),
            },
            {
              rotulo: "Situação na folha",
              opcoes: situacoes.map((atual) => ({
                rotulo: `${rotuloDaSituacao(atual.situacao)} (${atual.total})`,
                href: href({ situacao: atual.situacao }),
                ativa: filtros.situacao === atual.situacao,
              })),
            },
            {
              rotulo: "Escala",
              opcoes: [
                {
                  rotulo: "Sem escala",
                  href: href({ escala: "sem" }),
                  ativa: filtros.escala === "sem",
                },
                ...escalas.map((atual) => ({
                  rotulo: atual.nome,
                  href: href({ escala: atual.id }),
                  ativa: filtros.escala === atual.id,
                })),
              ],
            },
          ]}
        />
      </FaixaDaLista>

      <ListaFuncionarios
        // A selecao vale para o que esta na tela: filtro ou pagina nova recomeca.
        key={JSON.stringify(filtros)}
        funcionarios={pagina.funcionarios}
        escalas={escalas}
        hoje={hojeNoPortal()}
        filtrada={filtrada}
        hrefLimpar={ROTA_FUNCIONARIOS}
      />

      <Paginacao
        pagina={pagina.pagina}
        porPagina={FUNCIONARIOS_POR_PAGINA}
        total={pagina.total}
        hrefAnterior={href({ pagina: pagina.pagina - 1 > 1 ? pagina.pagina - 1 : null })}
        hrefSeguinte={href({ pagina: pagina.pagina + 1 })}
      />
    </div>
  );
}
