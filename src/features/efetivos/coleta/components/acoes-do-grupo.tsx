"use client";

import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { Confirmacao } from "@/components/confirmacao";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { salvarGrupo } from "@/features/efetivos/coleta/actions";
import { estadoInicialGrupo, type GrupoMonitorado } from "@/features/efetivos/coleta/types";
import { ExtrairAgora } from "@/features/efetivos/extracao/components/extrair-agora";
import type { PostoParaEscolha } from "@/features/postos/types";

import { PainelDoGrupo, type GrupoDoPainel } from "./painel-do-grupo";

/**
 * A barra da tela do grupo: o caminho (grupo e posto padrao), o navegador de
 * dia, "Extrair agora" e o "⋯" com Editar grupo e Desativar. Mora num
 * componente client porque o "⋯" abre o painel de edicao.
 */
export function AcoesDoGrupo({
  grupo,
  postos,
  dia,
  rotuloDoDia,
  hrefAnterior,
  hrefSeguinte,
  extracaoLigada,
}: {
  grupo: GrupoMonitorado;
  postos: readonly PostoParaEscolha[];
  dia: string;
  /** "Seg 14/12 · hoje". */
  rotuloDoDia: string;
  hrefAnterior: string;
  /** `null` em hoje: o dia seguinte ainda nao aconteceu. */
  hrefSeguinte: string | null;
  extracaoLigada: boolean;
}) {
  const [editando, setEditando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [estado, enviar, pendente] = useActionState(salvarGrupo, estadoInicialGrupo);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    } else if (estado.status === "error") {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  const doPainel: GrupoDoPainel = {
    id: grupo.id,
    grupoId: grupo.grupoId,
    nome: grupo.nome,
    postoId: grupo.posto?.id ?? null,
    ativo: grupo.ativo,
    observacoesExtracao: grupo.observacoesExtracao,
  };

  /** Desativar e reativar sao o mesmo cadastro, com a caixa Coletar trocada. */
  function definirColeta(ativo: boolean) {
    const dados = new FormData();
    dados.set("id", grupo.id);
    dados.set("grupoId", grupo.grupoId);
    dados.set("nome", grupo.nome);
    dados.set("postoId", grupo.posto?.id ?? "");
    dados.set("observacoesExtracao", grupo.observacoesExtracao ?? "");

    if (ativo) {
      dados.set("ativo", "on");
    }

    startTransition(() => enviar(dados));
  }

  return (
    <>
      <BarraDaPagina
        trilha={[grupo.nome]}
        contagem={
          <>
            {grupo.posto ? (
              <span
                title={grupo.posto.nome}
                className="bg-muted text-foreground rounded-sm px-1.5 font-mono text-xs"
              >
                {grupo.posto.codigo}
              </span>
            ) : null}
            {grupo.ativo ? null : <span className="ml-2">Desativado</span>}
          </>
        }
        acoes={
          <div className="flex items-center gap-2">
            <nav aria-label="Dia" className="flex items-center">
              <Button asChild variant="ghost" size="icon-sm" aria-label="Dia anterior">
                <Link href={hrefAnterior}>
                  <ChevronLeft aria-hidden />
                </Link>
              </Button>
              <span className="min-w-28 text-center tabular-nums">{rotuloDoDia}</span>
              {hrefSeguinte ? (
                <Button asChild variant="ghost" size="icon-sm" aria-label="Dia seguinte">
                  <Link href={hrefSeguinte}>
                    <ChevronRight aria-hidden />
                  </Link>
                </Button>
              ) : (
                <Button variant="ghost" size="icon-sm" aria-label="Dia seguinte" disabled>
                  <ChevronRight aria-hidden />
                </Button>
              )}
            </nav>

            <ExtrairAgora grupoId={grupo.id} dia={dia} ligada={extracaoLigada} />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Mais ações" disabled={pendente}>
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditando(true)}>Editar grupo</DropdownMenuItem>
                {grupo.ativo ? (
                  <DropdownMenuItem variant="destructive" onSelect={() => setConfirmando(true)}>
                    Desativar
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={() => definirColeta(true)}>Reativar</DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      <PainelDoGrupo
        grupo={editando ? doPainel : null}
        postos={postos}
        aoFechar={() => setEditando(false)}
      />

      <Confirmacao
        aberta={confirmando}
        aoMudar={setConfirmando}
        pergunta={`Desativar a coleta de ${grupo.nome}?`}
        consequencia="As mensagens que chegarem enquanto ele estiver desativado não são guardadas, e não há como recuperá-las depois. As já coletadas continuam aqui."
        verbo="Desativar"
        perigo
        pendente={pendente}
        aoConfirmar={() => {
          setConfirmando(false);
          definirColeta(false);
        }}
      />
    </>
  );
}
