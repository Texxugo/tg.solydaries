"use client";

import { FileDown, ImageIcon, Plus, SearchX, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { diaDaSemana, formatarData } from "@/features/competencias/periodo";
import { ModalOcorrencia } from "@/features/ocorrencias/components/modal-ocorrencia";
import {
  hrefDaEvidencia,
  hrefDoDocumento,
  type OcorrenciaResumo,
} from "@/features/ocorrencias/types";
import type { PostoParaEscolha } from "@/features/postos/types";

/**
 * A lista da competencia e o modal que a alimenta.
 *
 * Client porque o modal e um so para a tela inteira — abrir uma linha so troca
 * qual ocorrencia ele mostra, sem navegar. Busca, filtro e pagina continuam na
 * URL, desenhados pelo Server Component em volta.
 */
export function PainelOcorrencias({
  ocorrencias,
  filtrado,
  postos,
  periodo,
  dataPadrao,
}: {
  ocorrencias: OcorrenciaResumo[];
  filtrado: boolean;
  /** Os postos ativos, para o campo do modal. */
  postos: readonly PostoParaEscolha[];
  periodo: { inicio: string; fim: string };
  dataPadrao: string;
}) {
  // `ocorrencia: null` registra uma nova. Fechar nao a esquece: o titulo do
  // modal continua o mesmo durante a animacao de saida.
  const [modal, setModal] = useState<{ aberto: boolean; ocorrencia: OcorrenciaResumo | null }>({
    aberto: false,
    ocorrencia: null,
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          onClick={() => setModal({ aberto: true, ocorrencia: null })}
          disabled={postos.length === 0}
        >
          <Plus aria-hidden />
          Registrar ocorrencia
        </Button>
        {postos.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nenhum posto ativo: cadastre o posto em Postos de trabalho antes.
          </p>
        ) : null}
      </div>

      {ocorrencias.length === 0 ? (
        <Card>
          <CardContent className="text-muted-foreground flex flex-col items-center gap-2 py-10 text-center text-sm">
            {filtrado ? (
              <>
                <SearchX className="size-6" aria-hidden />
                <p>Nenhuma ocorrencia desta competencia atende a busca e ao filtro.</p>
              </>
            ) : (
              <>
                <TriangleAlert className="size-6" aria-hidden />
                <p>Nenhuma ocorrencia registrada nesta competencia.</p>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Data</TableHead>
              <TableHead>Posto</TableHead>
              <TableHead>Assunto</TableHead>
              <TableHead>Evidencias</TableHead>
              <TableHead className="sr-only">Acoes</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ocorrencias.map((ocorrencia) => (
              <TableRow key={ocorrencia.id}>
                <TableCell className="align-top whitespace-normal">
                  <div>{formatarData(ocorrencia.data)}</div>
                  <p className="text-muted-foreground text-sm">{diaDaSemana(ocorrencia.data)}</p>
                </TableCell>

                <TableCell className="align-top whitespace-normal">
                  <div className="font-medium">{ocorrencia.posto.codigo}</div>
                  <p className="text-muted-foreground text-sm">{ocorrencia.posto.nome}</p>
                </TableCell>

                <TableCell className="max-w-md align-top whitespace-normal">
                  <div className="font-medium">{ocorrencia.assunto}</div>
                  <p className="text-muted-foreground line-clamp-2 text-sm">
                    {ocorrencia.descricao}
                  </p>
                </TableCell>

                <TableCell className="align-top whitespace-normal">
                  {ocorrencia.evidencias.length === 0 ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    <ul className="space-y-0.5">
                      {ocorrencia.evidencias.map((evidencia) => (
                        <li key={evidencia.id}>
                          <a
                            href={hrefDaEvidencia(evidencia.id)}
                            target="_blank"
                            rel="noopener"
                            className="inline-flex max-w-48 items-center gap-1 text-sm hover:underline"
                          >
                            <ImageIcon className="size-3.5 shrink-0" aria-hidden />
                            <span className="truncate">{evidencia.nome}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </TableCell>

                <TableCell className="align-top">
                  <div className="flex justify-end gap-1">
                    {/* `<a download>`, e nao `Link`: o `Link` tentaria navegar ate um arquivo. */}
                    <Button asChild variant="ghost" size="sm">
                      <a href={hrefDoDocumento(ocorrencia.id)} download>
                        <FileDown aria-hidden />
                        Word
                        <span className="sr-only">
                          {" "}
                          da ocorrencia de {formatarData(ocorrencia.data)}
                        </span>
                      </a>
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setModal({ aberto: true, ocorrencia })}
                    >
                      Abrir
                      <span className="sr-only">
                        {" "}
                        a ocorrencia de {formatarData(ocorrencia.data)}
                      </span>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <ModalOcorrencia
        aberto={modal.aberto}
        aoFechar={() => setModal((atual) => ({ ...atual, aberto: false }))}
        ocorrencia={modal.ocorrencia}
        postos={postos}
        periodo={periodo}
        dataPadrao={dataPadrao}
      />
    </div>
  );
}
