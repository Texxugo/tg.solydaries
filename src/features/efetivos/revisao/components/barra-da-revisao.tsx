"use client";

import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState } from "react";
import { toast } from "sonner";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { ChipSituacao, type TomDaSituacao } from "@/components/chip-situacao";
import { Confirmacao } from "@/components/confirmacao";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { RelatorioEfetivoStatus } from "@/db/schema";
import { STATUS_DO_RELATORIO } from "@/features/efetivos/extracao/types";
import { descartarRelatorio } from "@/features/efetivos/revisao/actions";
import {
  ROTA_REVISAO,
  estadoInicialRevisao,
  hrefDoRelatorio,
  type RelatorioParaRevisar,
  type RevisaoState,
} from "@/features/efetivos/revisao/types";

const TOM_DO_STATUS: Record<RelatorioEfetivoStatus, TomDaSituacao> = {
  a_confirmar: "destaque",
  confirmado: "ok",
  descartado: "neutro",
  substituido: "neutro",
};

/**
 * A barra da revisao: o caminho (posto e dia), o selo, a posicao na fila com
 * anterior e proximo, e o "⋯" com Descartar. Client porque o descarte pede
 * confirmacao num modal.
 */
export function BarraDaRevisao({
  relatorio,
  titulo,
}: {
  relatorio: RelatorioParaRevisar;
  /** "GP01 · Seg 14/12". */
  titulo: string;
}) {
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [, despachar, pendente] = useActionState(
    async (anterior: RevisaoState, dados: FormData) => {
      const resposta = await descartarRelatorio(anterior, dados);

      if (resposta.status === "success") {
        toast.success(resposta.mensagem);
        setConfirmando(false);
        router.push(resposta.destino ?? ROTA_REVISAO);
        // O contador do menu mora no layout, que a navegacao nao rele.
        router.refresh();
      } else {
        toast.error(resposta.mensagem);
      }

      return resposta;
    },
    estadoInicialRevisao,
  );

  const { fila } = relatorio;

  return (
    <>
      <BarraDaPagina
        trilha={[titulo]}
        contagem={
          <ChipSituacao tom={TOM_DO_STATUS[relatorio.status]}>
            {STATUS_DO_RELATORIO[relatorio.status]}
          </ChipSituacao>
        }
        acoes={
          <div className="flex items-center gap-2">
            {fila ? (
              <nav aria-label="Fila de revisão" className="flex items-center">
                <Vizinho id={fila.anteriorId} rotulo="Relatório anterior">
                  <ChevronLeft aria-hidden />
                </Vizinho>
                <span className="text-muted-foreground min-w-14 text-center tabular-nums">
                  {fila.posicao} de {fila.total}
                </span>
                <Vizinho id={fila.proximoId} rotulo="Próximo relatório">
                  <ChevronRight aria-hidden />
                </Vizinho>
              </nav>
            ) : null}

            {relatorio.status === "a_confirmar" ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="Mais ações">
                    <MoreHorizontal aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem variant="destructive" onSelect={() => setConfirmando(true)}>
                    Descartar relatório…
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        }
      />

      <Confirmacao
        aberta={confirmando}
        aoMudar={setConfirmando}
        pergunta="Descartar este relatório?"
        consequencia="Ele sai da fila sem lançar ninguém. Dá para reabrir depois, na fila dos descartados."
        verbo="Descartar"
        perigo
        pendente={pendente}
        aoConfirmar={() => {
          const dados = new FormData();
          dados.set("relatorioId", relatorio.id);
          startTransition(() => despachar(dados));
        }}
      />
    </>
  );
}

function Vizinho({
  id,
  rotulo,
  children,
}: {
  id: string | null;
  rotulo: string;
  children: React.ReactNode;
}) {
  if (!id) {
    return (
      <Button variant="ghost" size="icon-sm" aria-label={rotulo} disabled>
        {children}
      </Button>
    );
  }

  return (
    <Button asChild variant="ghost" size="icon-sm" aria-label={rotulo}>
      <Link href={hrefDoRelatorio(id)}>{children}</Link>
    </Button>
  );
}
