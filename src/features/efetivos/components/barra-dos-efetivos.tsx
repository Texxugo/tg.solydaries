"use client";

import { ChevronLeft, ChevronRight, MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  diaAnterior,
  diaDaSemana,
  diaSeguinte,
  ehDataValida,
  formatarData,
} from "@/features/competencias/periodo";
import { ExportarEfetivos } from "@/features/efetivos/components/exportar-efetivos";
import {
  hrefDoDiaDeEfetivo,
  type FiltroDosPostos,
  type PostoDoLancamento,
} from "@/features/efetivos/types";

/**
 * A barra de Efetivos: o dia com anterior e seguinte (o rotulo abre o
 * calendario do navegador), e o "⋯" com a exportacao. Trocar o dia mantem o
 * posto e o filtro: quem confere o GP03 dia a dia nao quer voltar a escolhe-lo.
 */
export function BarraDosEfetivos({
  data,
  hoje,
  postoId,
  filtro,
  postos,
  trilha,
}: {
  data: string;
  hoje: string;
  postoId: string | null;
  filtro: FiltroDosPostos | null;
  postos: PostoDoLancamento[];
  trilha?: React.ReactNode[];
}) {
  const router = useRouter();
  const calendario = useRef<HTMLInputElement>(null);
  const [exportando, setExportando] = useState(false);
  /** Remonta o modal a cada abertura: o periodo e o posto vem da tela de agora. */
  const [abertura, setAbertura] = useState(0);
  const href = (dia: string) => hrefDoDiaDeEfetivo({ data: dia, postoId, filtro });

  return (
    <BarraDaPagina
      trilha={trilha}
      acoes={
        <div className="flex items-center gap-1">
          <Button asChild variant="ghost" size="icon-sm" aria-label="Dia anterior">
            <Link href={href(diaAnterior(data))}>
              <ChevronLeft aria-hidden />
            </Link>
          </Button>
          <span className="relative">
            <Button
              variant="ghost"
              size="sm"
              className="tabular-nums"
              onClick={() => calendario.current?.showPicker()}
            >
              {diaDaSemana(data)} {formatarData(data).slice(0, 5)}
              {data === hoje ? <span className="text-muted-foreground">· hoje</span> : null}
            </Button>
            <input
              ref={calendario}
              type="date"
              tabIndex={-1}
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-0"
              value={data}
              onChange={(evento) => {
                if (ehDataValida(evento.target.value)) {
                  router.push(href(evento.target.value));
                }
              }}
            />
          </span>
          <Button asChild variant="ghost" size="icon-sm" aria-label="Dia seguinte">
            <Link href={href(diaSeguinte(data))}>
              <ChevronRight aria-hidden />
            </Link>
          </Button>
          {data !== hoje ? (
            <Button asChild variant="ghost" size="sm">
              <Link href={href(hoje)}>Hoje</Link>
            </Button>
          ) : null}

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Mais ações" className="ml-1">
                <MoreHorizontal aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => {
                  setAbertura((atual) => atual + 1);
                  setExportando(true);
                }}
              >
                Exportar XLS…
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <ExportarEfetivos
            key={abertura}
            data={data}
            postoId={postoId}
            postos={postos}
            aberto={exportando}
            aoMudar={setExportando}
          />
        </div>
      }
    />
  );
}
