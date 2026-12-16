import Link from "next/link";

import { ChipDeFiltro } from "@/components/lista/chip-de-filtro";
import { CABECALHO_FIXO, FaixaDaLista, ROLAGEM_DA_TABELA } from "@/components/lista/faixa-da-lista";
import { LinhaClicavel } from "@/components/lista/linha-clicavel";
import { MenuDeFiltro } from "@/components/lista/menu-de-filtro";
import { Paginacao } from "@/components/lista/paginacao";
import { Table, TableBody, TableCell, TableHead, TableHeader } from "@/components/ui/table";
import { STATUS_DO_RELATORIO } from "@/features/efetivos/extracao/types";
import {
  RELATORIOS_POR_PAGINA,
  STATUS_DA_FILA,
  hrefDaFila,
  hrefDoRelatorio,
  type PaginaDaFila,
  type StatusDaFila,
} from "@/features/efetivos/revisao/types";
import { cn } from "@/lib/utils";

/**
 * A fila dos relatorios extraidos, por status: a faixa com o chip do status e
 * a tabela, uma linha por relatorio. "A confirmar" e o padrao, fora da URL.
 */
export function FilaDeRevisao({ status, pagina }: { status: StatusDaFila; pagina: PaginaDaFila }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <FaixaDaLista
        direita={
          status !== "a_confirmar" && pagina.aConfirmar > 0 ? (
            <Link href={hrefDaFila({ status: "a_confirmar" })} className="hover:text-foreground">
              {pagina.aConfirmar} a confirmar
            </Link>
          ) : null
        }
      >
        {status !== "a_confirmar" ? (
          <ChipDeFiltro
            rotulo="Status"
            valor={STATUS_DO_RELATORIO[status]}
            hrefSemFiltro={hrefDaFila({ status: "a_confirmar" })}
          />
        ) : null}
        <MenuDeFiltro
          grupos={[
            {
              rotulo: "Status",
              opcoes: STATUS_DA_FILA.map((opcao) => ({
                rotulo: STATUS_DO_RELATORIO[opcao],
                href: hrefDaFila({ status: opcao }),
                ativa: opcao === status,
              })),
            },
          ]}
        />
      </FaixaDaLista>

      {pagina.relatorios.length === 0 ? (
        <p className="text-muted-foreground px-4 py-10 text-center">
          {status === "a_confirmar"
            ? "Nenhum relatório a confirmar."
            : `Nenhum relatório ${STATUS_DO_RELATORIO[status].toLowerCase()}.`}
        </p>
      ) : (
        <Table containerClassName={ROLAGEM_DA_TABELA}>
          <TableHeader className={CABECALHO_FIXO}>
            <tr>
              <TableHead className="pl-4">Data</TableHead>
              <TableHead>Posto</TableHead>
              <TableHead>Grupo</TableHead>
              <TableHead>Recebida</TableHead>
              <TableHead className="text-right">Pessoas</TableHead>
              <TableHead>Para conferir</TableHead>
              {status === "a_confirmar" ? null : <TableHead>Revisado</TableHead>}
            </tr>
          </TableHeader>
          <TableBody>
            {pagina.relatorios.map((relatorio) => (
              <LinhaClicavel key={relatorio.id} href={hrefDoRelatorio(relatorio.id)}>
                <TableCell className="pl-4 whitespace-nowrap tabular-nums">
                  <Link
                    href={hrefDoRelatorio(relatorio.id)}
                    className="font-medium hover:underline"
                  >
                    {relatorio.data}
                  </Link>
                  {relatorio.dataInferida ? (
                    <span className="text-muted-foreground"> (envio)</span>
                  ) : null}
                </TableCell>
                <TableCell
                  className={cn(relatorio.postoCasado ? "font-mono" : "text-muted-foreground")}
                >
                  {relatorio.posto}
                </TableCell>
                <TableCell className="max-w-56 truncate">{relatorio.grupo}</TableCell>
                <TableCell className="whitespace-nowrap tabular-nums">
                  {relatorio.recebida ?? <span className="text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="text-right tabular-nums">{relatorio.registros}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {relatorio.pendencias + relatorio.alertas === 0 ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <span className="text-aviso">
                      {[
                        relatorio.pendencias
                          ? `${relatorio.pendencias} ${relatorio.pendencias === 1 ? "linha" : "linhas"}`
                          : null,
                        relatorio.alertas
                          ? `${relatorio.alertas} ${relatorio.alertas === 1 ? "alerta" : "alertas"}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  )}
                </TableCell>
                {status === "a_confirmar" ? null : (
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {relatorio.revisao
                      ? `${relatorio.revisao.nome ?? "—"}, ${relatorio.revisao.em}`
                      : "—"}
                  </TableCell>
                )}
              </LinhaClicavel>
            ))}
          </TableBody>
        </Table>
      )}

      <Paginacao
        pagina={pagina.pagina}
        porPagina={RELATORIOS_POR_PAGINA}
        total={pagina.total}
        hrefAnterior={hrefDaFila({ status, pagina: pagina.pagina - 1 })}
        hrefSeguinte={hrefDaFila({ status, pagina: pagina.pagina + 1 })}
      />
    </div>
  );
}
