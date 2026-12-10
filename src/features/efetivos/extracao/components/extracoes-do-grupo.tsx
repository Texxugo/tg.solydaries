import { AlertTriangle } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { hrefDoRelatorio } from "@/features/efetivos/revisao/types";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import {
  CONFIANCAS,
  STATUS_DA_EXTRACAO,
  STATUS_DO_RELATORIO,
  type ExtracaoNaTela,
  type RelatorioExtraidoNaTela,
} from "../types";

/**
 * As leituras mais recentes do grupo e o que cada uma entendeu. E so
 * conferencia: confirmar e corrigir os relatorios e da tela de revisao (fase
 * 3). O que nao casou com o cadastro aparece em italico, com o texto do lider.
 */
export function ExtracoesDoGrupo({ extracoes }: { extracoes: ExtracaoNaTela[] }) {
  if (extracoes.length === 0) {
    return (
      <p className="text-muted-foreground py-10 text-center text-sm">
        Nenhuma extracao deste grupo ainda.
      </p>
    );
  }

  return (
    <ol className="space-y-3">
      {extracoes.map((extracao) => (
        <li key={extracao.id}>
          <Extracao extracao={extracao} />
        </li>
      ))}
    </ol>
  );
}

function Extracao({ extracao }: { extracao: ExtracaoNaTela }) {
  const registros = extracao.relatorios.reduce(
    (soma, relatorio) => soma + relatorio.registros.length,
    0,
  );

  return (
    <Card size="sm">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm">
            <span className="font-medium">Dia {extracao.dia}</span>
            <span className="text-muted-foreground">
              {" "}
              · {extracao.mensagens} mensagem(ns) · lida em {extracao.iniciadaEm}
            </span>
          </div>
          <Badge
            variant={
              extracao.status === "erro"
                ? "destructive"
                : extracao.status === "concluida"
                  ? "secondary"
                  : "outline"
            }
          >
            {STATUS_DA_EXTRACAO[extracao.status]}
          </Badge>
        </div>

        {extracao.erro ? <p className="text-destructive text-sm">{extracao.erro}</p> : null}

        {extracao.status === "concluida" ? (
          <p className="text-muted-foreground text-sm">
            {extracao.relatorios.length} relatorio(s), {registros} registro(s)
          </p>
        ) : null}

        {extracao.relatorios.map((relatorio) => (
          <Relatorio key={relatorio.id} relatorio={relatorio} />
        ))}

        <p className="text-muted-foreground text-xs">
          {extracao.modelo}
          {extracao.tokens ? ` · ${extracao.tokens}` : null}
        </p>
      </CardContent>
    </Card>
  );
}

function Relatorio({ relatorio }: { relatorio: RelatorioExtraidoNaTela }) {
  const apagado = relatorio.status === "substituido" || relatorio.status === "descartado";

  return (
    <details className="rounded-md border" open={!apagado}>
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-3 py-2 text-sm">
        <span className={relatorio.postoCasado ? "font-medium" : "font-medium italic"}>
          {relatorio.posto}
        </span>
        <span className="text-muted-foreground">
          {relatorio.data}
          {relatorio.dataInferida ? " (data inferida)" : null}
          {relatorio.periodo ? ` · ${relatorio.periodo}` : null}
          {relatorio.cidade ? ` · ${relatorio.cidade}` : null}
          {relatorio.horaDaMensagem ? ` · mensagem das ${relatorio.horaDaMensagem}` : null}
        </span>
        <Badge variant={apagado ? "ghost" : "outline"}>
          {STATUS_DO_RELATORIO[relatorio.status]}
        </Badge>
        <Link
          href={hrefDoRelatorio(relatorio.id)}
          className="ml-auto underline-offset-4 hover:underline"
        >
          {relatorio.status === "a_confirmar" ? "Revisar" : "Abrir"}
        </Link>
      </summary>

      <div className="space-y-3 border-t px-3 py-3">
        {relatorio.alertas.length > 0 ? (
          <ul className="space-y-1 text-sm">
            {relatorio.alertas.map((alerta, indice) => (
              <li key={indice} className="flex items-start gap-2">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden
                />
                {alerta}
              </li>
            ))}
          </ul>
        ) : null}

        {relatorio.registros.length > 0 ? (
          <div className="overflow-x-auto">
            <Table className="w-0 min-w-full text-xs">
              <TableHeader>
                <TableRow>
                  <TableHead>Local</TableHead>
                  <TableHead>Pessoa</TableHead>
                  <TableHead>Horario</TableHead>
                  <TableHead>Escala</TableHead>
                  <TableHead>Excecao</TableHead>
                  <TableHead>Confianca</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {relatorio.registros.map((registro) => (
                  <TableRow key={registro.id}>
                    <TableCell className={registro.localCasado ? undefined : "italic"}>
                      {registro.local ?? "—"}
                      {registro.vaga ? ` ${registro.vaga}` : null}
                    </TableCell>
                    <TableCell className={registro.pessoaCasada ? undefined : "italic"}>
                      {registro.pessoa}
                      {registro.freelancer ? (
                        <span className="text-muted-foreground"> · freelancer</span>
                      ) : registro.possivelFreelancer ? (
                        <span className="text-muted-foreground"> · possivel freelancer</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{registro.horario ?? "—"}</TableCell>
                    <TableCell>{registro.escala ?? "—"}</TableCell>
                    <TableCell>{registro.excecao ?? "—"}</TableCell>
                    <TableCell>{CONFIANCAS[registro.confianca]}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">Nenhum registro.</p>
        )}

        {relatorio.lideranca.length > 0 ? (
          <p className="text-muted-foreground text-sm">{relatorio.lideranca.join(" · ")}</p>
        ) : null}
      </div>
    </details>
  );
}
