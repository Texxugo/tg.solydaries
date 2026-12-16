"use client";

import { ChevronDown, LoaderCircle, MessageSquarePlus, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { definirGrupoOculto } from "@/features/efetivos/coleta/actions";
import {
  ROTA_GRUPOS_EFETIVO,
  estadoInicialAcao,
  type GrupoNaoCadastrado,
} from "@/features/efetivos/coleta/types";
import type { PostoParaEscolha } from "@/features/postos/types";
import { usePreferenciaLocal } from "@/hooks/use-preferencia-local";
import { cn } from "@/lib/utils";

import { PainelDoGrupo, type GrupoDoPainel } from "./painel-do-grupo";

const NOVO: GrupoDoPainel = {
  id: null,
  grupoId: "",
  nome: "",
  postoId: null,
  ativo: true,
  observacoesExtracao: null,
};

/**
 * O que a lista de grupos tem de interativo: o "⋯" da barra ("Cadastrar pelo
 * ID..."), a faixa dos grupos que mandaram mensagem sem estar cadastrados e o
 * painel de cadastro que os dois abrem. A tabela dos cadastrados e Server
 * Component e fica na pagina.
 *
 * A faixa tem outro desenho de proposito: e fila de trabalho, e nao mais uma
 * lista — cadastrar dali ja traz o ID e o nome que a Z-API mandou.
 */
export function CadastroDeGrupos({
  contagem,
  naoCadastrados,
  ocultos,
  mostrandoOcultos,
  postos,
}: {
  contagem: number;
  naoCadastrados: GrupoNaoCadastrado[];
  ocultos: number;
  mostrandoOcultos: boolean;
  postos: readonly PostoParaEscolha[];
}) {
  const [aberto, setAberto] = useState<GrupoDoPainel | null>(null);
  // Recolhida, a faixa fica so com a linha do resumo; a escolha vale para as
  // proximas visitas, porque a fila costuma ser a mesma de um dia para o outro.
  const [recolhida, setRecolhida] = usePreferenciaLocal("tg-grupos-detectados-recolhida", false);

  const novos = naoCadastrados.filter((grupo) => !grupo.oculto);
  const ignorados = naoCadastrados.filter((grupo) => grupo.oculto);

  return (
    <>
      <BarraDaPagina
        contagem={contagem}
        acoes={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Mais ações">
                <MoreHorizontal aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setAberto({ ...NOVO, idEditavel: true })}>
                Cadastrar pelo ID…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      {novos.length > 0 || mostrandoOcultos ? (
        <section
          aria-label="Grupos não cadastrados"
          className="border-primary/20 bg-primary/5 shrink-0 space-y-2 border-b px-4 py-3"
        >
          <div className="flex items-center gap-2">
            <MessageSquarePlus className="text-primary size-4 shrink-0" aria-hidden />
            <p className="min-w-0 flex-1">
              {novos.length === 0 ? (
                "Nenhum grupo novo mandou mensagem"
              ) : (
                <>
                  <span className="font-medium">
                    {novos.length === 1
                      ? "1 grupo novo mandou mensagem"
                      : `${novos.length} grupos novos mandaram mensagem`}
                  </span>
                </>
              )}
              <span className="text-muted-foreground">
                {" "}
                · o conteúdo só é guardado depois do cadastro
              </span>
            </p>
            {ocultos > 0 || mostrandoOcultos ? (
              <Link
                href={mostrandoOcultos ? ROTA_GRUPOS_EFETIVO : `${ROTA_GRUPOS_EFETIVO}?ocultos=1`}
                className="text-muted-foreground hover:text-foreground text-xs"
              >
                {mostrandoOcultos
                  ? "Esconder os ignorados"
                  : `${ocultos} ignorado${ocultos === 1 ? "" : "s"}`}
              </Link>
            ) : null}
            {naoCadastrados.length > 0 ? (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-expanded={!recolhida}
                aria-controls="grupos-detectados"
                aria-label={recolhida ? "Mostrar os grupos" : "Recolher os grupos"}
                title={recolhida ? "Mostrar os grupos" : "Recolher os grupos"}
                onClick={() => setRecolhida(!recolhida)}
              >
                <ChevronDown
                  aria-hidden
                  className={cn("transition-transform", recolhida && "-rotate-90")}
                />
              </Button>
            ) : null}
          </div>

          {naoCadastrados.length > 0 && !recolhida ? (
            <ul
              id="grupos-detectados"
              className="bg-background divide-y rounded-md border shadow-xs"
            >
              {[...novos, ...ignorados].map((grupo) => (
                <li
                  key={grupo.grupoId}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2",
                    grupo.oculto && "text-muted-foreground",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {grupo.nome ?? <span className="text-muted-foreground">Sem nome</span>}
                      {grupo.oculto ? (
                        <span className="text-muted-foreground ml-2 text-xs font-normal">
                          ignorado
                        </span>
                      ) : null}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {grupo.mensagens === 1 ? "1 mensagem" : `${grupo.mensagens} mensagens`} ·
                      última {grupo.ultimaMensagem} ·{" "}
                      <span className="font-mono">{grupo.grupoId}</span>
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() =>
                      setAberto({ ...NOVO, grupoId: grupo.grupoId, nome: grupo.nome ?? "" })
                    }
                  >
                    Cadastrar
                  </Button>
                  <Ignorar grupoId={grupo.grupoId} oculto={grupo.oculto} />
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <PainelDoGrupo grupo={aberto} postos={postos} aoFechar={() => setAberto(null)} />
    </>
  );
}

/** Tira da fila o grupo que nunca vai ser acompanhado — ou o devolve a ela. */
function Ignorar({ grupoId, oculto }: { grupoId: string; oculto: boolean }) {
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
        {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
        {oculto ? "Voltar à fila" : "Ignorar"}
      </Button>
    </form>
  );
}
