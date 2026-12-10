import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CONFIANCAS } from "@/features/efetivos/extracao/types";
import type { RelatorioParaRevisar } from "@/features/efetivos/revisao/types";

/**
 * O relatorio ja revisado (ou substituido), so para consulta: o que a
 * confirmacao gravou e o que a mensagem dizia, linha a linha.
 */
export function RelatorioRevisado({ relatorio }: { relatorio: RelatorioParaRevisar }) {
  const confirmado = relatorio.status === "confirmado";

  return (
    <div className="min-w-0 space-y-6">
      {confirmado ? (
        <section className="space-y-2">
          <h2 className="text-sm font-medium">Lancado</h2>
          {relatorio.lancados.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Nenhum lancamento deste relatorio existe mais.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <Table className="w-0 min-w-full">
                <TableHeader>
                  <TableRow>
                    <TableHead>Pessoa</TableHead>
                    <TableHead>Local</TableHead>
                    <TableHead>Horario</TableHead>
                    <TableHead>Excecao</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {relatorio.lancados.map((lancamento) => (
                    <TableRow key={lancamento.id}>
                      <TableCell>
                        {lancamento.nome}
                        {lancamento.acrescentado ? (
                          <Badge variant="outline" className="ml-2">
                            Acrescentado
                          </Badge>
                        ) : null}
                      </TableCell>
                      <TableCell>{lancamento.local}</TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums">
                        {lancamento.horario}
                      </TableCell>
                      <TableCell>{lancamento.excecao ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-sm font-medium">O que a leitura entendeu</h2>
        <div className="overflow-x-auto rounded-xl border">
          <Table className="w-0 min-w-full">
            <TableHeader>
              <TableRow>
                <TableHead>Pessoa</TableHead>
                <TableHead>Local</TableHead>
                <TableHead>Horario</TableHead>
                <TableHead>Escala</TableHead>
                <TableHead>Excecao</TableHead>
                <TableHead>Confianca</TableHead>
                {confirmado ? <TableHead /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {relatorio.linhas.map((linha) => (
                <TableRow key={linha.chave}>
                  <TableCell>{linha.pessoaTexto}</TableCell>
                  <TableCell>
                    {linha.localTexto ?? "—"}
                    {linha.vaga ? ` (vaga ${linha.vaga})` : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {linha.entrada || "?"}-{linha.saida || "?"}
                  </TableCell>
                  <TableCell>{linha.escala ?? "—"}</TableCell>
                  <TableCell>{linha.excecaoLida ?? "—"}</TableCell>
                  <TableCell>{linha.confianca ? CONFIANCAS[linha.confianca] : "—"}</TableCell>
                  {confirmado ? (
                    <TableCell className="text-muted-foreground whitespace-nowrap">
                      {linha.lancado ? "Lancado" : "Nao lancado"}
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
