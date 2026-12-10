"use client";

import { Eye, EyeOff, MessagesSquare, Pencil, Plus, UserPlus } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { definirGrupoOculto } from "@/features/efetivos/coleta/actions";
import {
  ROTA_GRUPOS_EFETIVO,
  estadoInicialAcao,
  hrefDoGrupo,
  type GrupoMonitorado,
  type GrupoNaoCadastrado,
} from "@/features/efetivos/coleta/types";
import type { PostoParaEscolha } from "@/features/postos/types";

import { ModalGrupo, type GrupoDoModal } from "./modal-grupo";

/**
 * Os grupos cadastrados e, abaixo, os que mandaram mensagem e ainda nao estao.
 * Um modal so para os dois: "Cadastrar" num grupo detectado abre o mesmo
 * formulario do "Novo grupo", ja com o id e o nome que a Z-API mandou.
 */
export function PainelDeGrupos({
  monitorados,
  naoCadastrados,
  ocultos,
  mostrandoOcultos,
  postos,
}: {
  monitorados: GrupoMonitorado[];
  naoCadastrados: GrupoNaoCadastrado[];
  ocultos: number;
  mostrandoOcultos: boolean;
  postos: readonly PostoParaEscolha[];
}) {
  const [aberto, setAberto] = useState<GrupoDoModal | null>(null);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>Grupos monitorados</CardTitle>
          <Button
            size="sm"
            onClick={() =>
              setAberto({
                id: null,
                grupoId: "",
                nome: "",
                postoId: null,
                ativo: true,
                observacoesExtracao: null,
              })
            }
          >
            <Plus aria-hidden />
            Novo grupo
          </Button>
        </CardHeader>
        <CardContent>
          {monitorados.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              Nenhum grupo cadastrado.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Grupo</TableHead>
                  <TableHead>Posto padrao</TableHead>
                  <TableHead className="text-right">Mensagens</TableHead>
                  <TableHead>Ultima</TableHead>
                  <TableHead>Situacao</TableHead>
                  <TableHead className="sr-only">Acoes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {monitorados.map((grupo) => (
                  <TableRow
                    key={grupo.id}
                    className={grupo.ativo ? undefined : "text-muted-foreground"}
                  >
                    <TableCell>
                      <div className="font-medium">{grupo.nome}</div>
                      <div className="text-muted-foreground font-mono text-xs">{grupo.grupoId}</div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {grupo.posto ? (
                        <span title={grupo.posto.nome}>{grupo.posto.codigo}</span>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{grupo.mensagens}</TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {grupo.ultimaMensagem ?? <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell>
                      {grupo.ativo ? (
                        <Badge variant="outline">Coletando</Badge>
                      ) : (
                        <Badge variant="ghost">Desativado</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="ghost" size="sm">
                          <Link href={hrefDoGrupo(grupo.id)}>
                            <MessagesSquare aria-hidden />
                            Mensagens
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setAberto({
                              id: grupo.id,
                              grupoId: grupo.grupoId,
                              nome: grupo.nome,
                              postoId: grupo.posto?.id ?? null,
                              ativo: grupo.ativo,
                              observacoesExtracao: grupo.observacoesExtracao,
                            })
                          }
                        >
                          <Pencil aria-hidden />
                          Editar
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle>Mandaram mensagem e nao estao cadastrados</CardTitle>
          {ocultos > 0 || mostrandoOcultos ? (
            <Button asChild variant="ghost" size="sm">
              <Link
                href={mostrandoOcultos ? ROTA_GRUPOS_EFETIVO : `${ROTA_GRUPOS_EFETIVO}?ocultos=1`}
              >
                {mostrandoOcultos ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                {mostrandoOcultos ? "Esconder os ocultos" : `Mostrar ocultos (${ocultos})`}
              </Link>
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {naoCadastrados.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              Nenhum grupo novo mandou mensagem.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Grupo</TableHead>
                  <TableHead className="text-right">Mensagens</TableHead>
                  <TableHead>Primeira</TableHead>
                  <TableHead>Ultima</TableHead>
                  <TableHead className="sr-only">Acoes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {naoCadastrados.map((grupo) => (
                  <TableRow
                    key={grupo.grupoId}
                    className={grupo.oculto ? "text-muted-foreground" : undefined}
                  >
                    <TableCell>
                      <div className="font-medium">
                        {grupo.nome ?? <span className="text-muted-foreground">Sem nome</span>}
                        {grupo.oculto ? (
                          <Badge variant="ghost" className="ml-2">
                            Oculto
                          </Badge>
                        ) : null}
                      </div>
                      <div className="text-muted-foreground font-mono text-xs">{grupo.grupoId}</div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{grupo.mensagens}</TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {grupo.primeiraMensagem}
                    </TableCell>
                    <TableCell className="text-sm whitespace-nowrap">
                      {grupo.ultimaMensagem}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setAberto({
                              id: null,
                              grupoId: grupo.grupoId,
                              nome: grupo.nome ?? "",
                              postoId: null,
                              ativo: true,
                              observacoesExtracao: null,
                            })
                          }
                        >
                          <UserPlus aria-hidden />
                          Cadastrar
                        </Button>
                        <Ocultar grupoId={grupo.grupoId} oculto={grupo.oculto} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ModalGrupo grupo={aberto} postos={postos} aoFechar={() => setAberto(null)} />
    </div>
  );
}

function Ocultar({ grupoId, oculto }: { grupoId: string; oculto: boolean }) {
  const [estado, formAction, pendente] = useActionState(definirGrupoOculto, estadoInicialAcao);

  useEffect(() => {
    if (estado.status === "error") {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  return (
    <form action={formAction}>
      <input type="hidden" name="grupoId" value={grupoId} />
      <input type="hidden" name="oculto" value={oculto ? "false" : "true"} />
      <Button type="submit" variant="ghost" size="sm" disabled={pendente}>
        {oculto ? <Eye aria-hidden /> : <EyeOff aria-hidden />}
        {oculto ? "Mostrar" : "Ocultar"}
      </Button>
    </form>
  );
}
