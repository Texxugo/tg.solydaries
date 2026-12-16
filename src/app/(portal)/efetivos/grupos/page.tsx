import type { Metadata } from "next";
import Link from "next/link";

import { ChipSituacao } from "@/components/chip-situacao";
import { ChipDeFiltro } from "@/components/lista/chip-de-filtro";
import { CABECALHO_FIXO, FaixaDaLista, ROLAGEM_DA_TABELA } from "@/components/lista/faixa-da-lista";
import { LinhaClicavel } from "@/components/lista/linha-clicavel";
import { MenuDeFiltro } from "@/components/lista/menu-de-filtro";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { exigirAcesso } from "@/features/auth/queries";
import { CadastroDeGrupos } from "@/features/efetivos/coleta/components/cadastro-de-grupos";
import {
  listarGruposMonitorados,
  listarGruposNaoCadastrados,
} from "@/features/efetivos/coleta/queries";
import { situacaoGruposSchema } from "@/features/efetivos/coleta/schema";
import {
  LEITURAS,
  ROTA_GRUPOS_EFETIVO,
  SITUACOES_DOS_GRUPOS,
  hrefDoGrupo,
  type SituacaoDosGrupos,
} from "@/features/efetivos/coleta/types";
import { AREA_EFETIVOS } from "@/features/efetivos/types";
import { listarPostosAtivos } from "@/features/postos/queries";
import { hrefDaLista } from "@/lib/url";

export const metadata: Metadata = {
  title: "Grupos de WhatsApp",
  description: "Os grupos em que os líderes mandam o efetivo do dia.",
};

const ROTULOS_DA_SITUACAO: Record<SituacaoDosGrupos, string> = {
  coletando: "Coletando",
  desativados: "Desativados",
  todos: "Todos",
};

export default async function GruposDoEfetivoPage({ searchParams }: PageProps<"/efetivos/grupos">) {
  // Repetida mesmo com o layout: layout nao roda em toda navegacao, e so exige
  // sessao, nao esta area.
  await exigirAcesso(AREA_EFETIVOS);

  const parametros = await searchParams;
  const mostrarOcultos = parametros.ocultos === "1";
  const situacao = situacaoGruposSchema.parse(parametros.situacao);

  const [monitorados, naoCadastrados, postosAtivos] = await Promise.all([
    listarGruposMonitorados(),
    listarGruposNaoCadastrados(mostrarOcultos),
    listarPostosAtivos(),
  ]);

  const grupos = monitorados.filter((grupo) =>
    situacao === "todos" ? true : grupo.ativo === (situacao === "coletando"),
  );
  const fora = monitorados.length - grupos.length;

  // "coletando" e o padrao, e por isso nao vai na URL.
  const comSituacao = (valor: SituacaoDosGrupos) =>
    hrefDaLista(ROTA_GRUPOS_EFETIVO, parametros, {
      situacao: valor === "coletando" ? null : valor,
    });

  // Sem grupo novo na fila, a faixa nao aparece; os ignorados se alcancam daqui.
  const semFila = naoCadastrados.grupos.length === 0 && !mostrarOcultos;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CadastroDeGrupos
        contagem={grupos.length}
        naoCadastrados={naoCadastrados.grupos}
        ocultos={naoCadastrados.ocultos}
        mostrandoOcultos={mostrarOcultos}
        postos={postosAtivos}
      />

      <FaixaDaLista
        direita={
          <>
            {fora > 0 && situacao !== "todos" ? (
              <Link href={comSituacao("todos")} className="hover:text-foreground">
                {fora} {situacao === "coletando" ? "desativado" : "coletando"}
                {fora === 1 || situacao !== "coletando" ? "" : "s"}
              </Link>
            ) : null}
            {semFila && naoCadastrados.ocultos > 0 ? (
              <Link href={`${ROTA_GRUPOS_EFETIVO}?ocultos=1`} className="hover:text-foreground">
                {naoCadastrados.ocultos} ignorado{naoCadastrados.ocultos === 1 ? "" : "s"}
              </Link>
            ) : null}
          </>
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
              opcoes: SITUACOES_DOS_GRUPOS.map((valor) => ({
                rotulo: ROTULOS_DA_SITUACAO[valor],
                href: comSituacao(valor),
                ativa: situacao === valor,
              })),
            },
          ]}
        />
      </FaixaDaLista>

      {grupos.length === 0 ? (
        <p className="text-muted-foreground px-4 py-10 text-center">
          {monitorados.length === 0
            ? "Nenhum grupo cadastrado. Os grupos que mandarem mensagem aparecem no topo, para cadastrar."
            : "Nenhum grupo nesta situação."}
        </p>
      ) : (
        <Table containerClassName={ROLAGEM_DA_TABELA}>
          <TableHeader className={CABECALHO_FIXO}>
            <tr>
              <TableHead className="pl-4">Grupo</TableHead>
              <TableHead>Posto padrão</TableHead>
              <TableHead>Última mensagem</TableHead>
              <TableHead className="text-right">Hoje</TableHead>
              <TableHead>Extração de hoje</TableHead>
            </tr>
          </TableHeader>
          <TableBody>
            {grupos.map((grupo) => (
              <LinhaClicavel
                key={grupo.id}
                href={hrefDoGrupo(grupo.id)}
                className={grupo.ativo ? undefined : "text-muted-foreground"}
              >
                <TableCell className="pl-4">
                  <Link href={hrefDoGrupo(grupo.id)} className="font-medium hover:underline">
                    {grupo.nome}
                  </Link>
                  {grupo.ativo ? null : (
                    <span className="bg-muted ml-2 rounded-full px-1.5 text-xs">Desativado</span>
                  )}
                </TableCell>
                <TableCell>
                  {grupo.posto ? (
                    <span title={grupo.posto.nome} className="font-mono">
                      {grupo.posto.codigo}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="tabular-nums">
                  {grupo.ultimaMensagem ?? <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {grupo.hoje || <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell>
                  <ChipSituacao tom={LEITURAS[grupo.leituraDeHoje].tom}>
                    {LEITURAS[grupo.leituraDeHoje].rotulo}
                  </ChipSituacao>
                </TableCell>
              </LinhaClicavel>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
