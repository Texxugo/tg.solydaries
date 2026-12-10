import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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

/** A fila dos relatorios extraidos, por status, com links reais (funciona sem JS). */
export function FilaDeRevisao({ status, pagina }: { status: StatusDaFila; pagina: PaginaDaFila }) {
  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap gap-2" aria-label="Status">
        {STATUS_DA_FILA.map((opcao) => (
          <Button
            key={opcao}
            asChild
            size="sm"
            variant={opcao === status ? "secondary" : "ghost"}
            aria-current={opcao === status ? "page" : undefined}
          >
            <Link href={hrefDaFila({ status: opcao })}>
              {STATUS_DO_RELATORIO[opcao]}
              {opcao === "a_confirmar" ? (
                <Badge variant={pagina.aConfirmar > 0 ? "default" : "secondary"}>
                  {pagina.aConfirmar}
                </Badge>
              ) : null}
            </Link>
          </Button>
        ))}
      </nav>

      {pagina.relatorios.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
          {status === "a_confirmar"
            ? "Nenhum relatorio a confirmar."
            : `Nenhum relatorio ${STATUS_DO_RELATORIO[status].toLowerCase()}.`}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <Table className="w-0 min-w-full">
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Posto</TableHead>
                <TableHead>Grupo</TableHead>
                <TableHead>Recebida</TableHead>
                <TableHead className="text-right">Pessoas</TableHead>
                <TableHead>Para olhar</TableHead>
                {status === "a_confirmar" ? null : <TableHead>Revisado</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pagina.relatorios.map((relatorio) => (
                <TableRow key={relatorio.id}>
                  <TableCell className="whitespace-nowrap">
                    <Link
                      href={hrefDoRelatorio(relatorio.id)}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {relatorio.data}
                    </Link>
                    {relatorio.dataInferida ? (
                      <span className="text-muted-foreground"> (envio)</span>
                    ) : null}
                  </TableCell>
                  <TableCell
                    className={cn(!relatorio.postoCasado && "text-muted-foreground italic")}
                  >
                    {relatorio.posto}
                  </TableCell>
                  <TableCell className="max-w-56 truncate">{relatorio.grupo}</TableCell>
                  <TableCell className="whitespace-nowrap">{relatorio.recebida ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{relatorio.registros}</TableCell>
                  <TableCell className="whitespace-nowrap">
                    {relatorio.pendencias + relatorio.alertas === 0 ? (
                      <span className="text-muted-foreground">—</span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-400">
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
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Paginacao status={status} pagina={pagina} />
    </div>
  );
}

function Paginacao({ status, pagina }: { status: StatusDaFila; pagina: PaginaDaFila }) {
  if (pagina.total === 0) {
    return null;
  }

  const primeiro = (pagina.pagina - 1) * RELATORIOS_POR_PAGINA + 1;
  const ultimo = Math.min(pagina.pagina * RELATORIOS_POR_PAGINA, pagina.total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted-foreground text-sm">
        {pagina.total === 1
          ? "1 relatorio"
          : `Mostrando ${primeiro}–${ultimo} de ${pagina.total} relatorios`}
      </p>

      {pagina.paginas > 1 ? (
        <div className="flex items-center gap-2">
          <Passo
            href={hrefDaFila({ status, pagina: pagina.pagina - 1 })}
            disponivel={pagina.pagina > 1}
          >
            <ChevronLeft aria-hidden />
            Anterior
          </Passo>
          <Passo
            href={hrefDaFila({ status, pagina: pagina.pagina + 1 })}
            disponivel={pagina.pagina < pagina.paginas}
          >
            Proxima
            <ChevronRight aria-hidden />
          </Passo>
        </div>
      ) : null}
    </div>
  );
}

function Passo({
  href,
  disponivel,
  children,
}: {
  href: string;
  disponivel: boolean;
  children: ReactNode;
}) {
  if (!disponivel) {
    return (
      <Button variant="outline" size="sm" disabled>
        {children}
      </Button>
    );
  }

  return (
    <Button asChild variant="outline" size="sm">
      <Link href={href}>{children}</Link>
    </Button>
  );
}
