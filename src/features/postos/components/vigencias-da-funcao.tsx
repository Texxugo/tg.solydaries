"use client";

import { ChevronLeft, ChevronRight, LoaderCircle, Plus } from "lucide-react";
import { startTransition, useActionState, useEffect, useEffectEvent, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FuncaoTurma } from "@/db/schema";
import { formatarData } from "@/features/competencias/periodo";
import { ModelosDoCiclo, QuadradinhosDoCiclo } from "@/features/escalas/components/editor-do-ciclo";
import type { Ciclo } from "@/features/escalas/jornada";
import { removerVigencia, salvarVigencia } from "@/features/postos/actions";
import { estadoInicialVigencia, type PeriodoDaPrevia } from "@/features/postos/types";
import {
  ordenarVigencias,
  rotuloDaTurma,
  rotuloDaVigencia,
  TURMAS,
  type VigenciaDoCiclo,
} from "@/features/preenchimento/previsto";
import { cn } from "@/lib/utils";

import { FaixaDaCompetencia } from "./faixa-da-competencia";

/**
 * As vigencias de uma turma, no painel da funcao: cada uma numa linha
 * ("Desde sempre · 12x36 · 06:00-18:00"), a substituida apagada. Clicar abre a
 * linha para edicao, uma por vez; embaixo, "Mudança de escala a partir de uma
 * data". A contraescala sem vigencia nenhuma e um estado vazio com o botao de
 * adicionar.
 */
export function VigenciasDaTurma({
  funcaoId,
  turma,
  vigenciasDaFuncao,
  periodo,
  abrirNova = false,
}: {
  funcaoId: string;
  turma: FuncaoTurma;
  /** As das duas turmas: a outra aparece na previa, para comparar. */
  vigenciasDaFuncao: readonly VigenciaDoCiclo[];
  periodo: PeriodoDaPrevia;
  /** Abre ja no formulario da primeira vigencia (a funcao acabou de nascer). */
  abrirNova?: boolean;
}) {
  const vigencias = ordenarVigencias(
    vigenciasDaFuncao.filter((vigencia) => vigencia.turma === turma),
  );
  /** `"nova"`, o id da vigencia em edicao, ou `null`. Um formulario por vez. */
  const [editando, setEditando] = useState<string | null>(abrirNova ? "nova" : null);

  if (turma === "contraescala" && vigencias.length === 0 && editando !== "nova") {
    return (
      <section className="flex flex-col gap-2">
        <h3 className="font-semibold">Contraescala</h3>
        <div className="text-muted-foreground flex items-center justify-between gap-3 rounded-lg border border-dashed px-3 py-2.5">
          <span>Esta função não tem contraescala.</span>
          <Button type="button" variant="outline" size="sm" onClick={() => setEditando("nova")}>
            <Plus aria-hidden />
            Adicionar contraescala
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-semibold">{rotuloDaTurma(turma)}</h3>

      {vigencias.length > 0 ? (
        <ul className="divide-y rounded-lg border">
          {vigencias.map((vigencia, indice) => {
            const proxima = vigencias[indice + 1] ?? null;
            // Substituida antes do periodo: nao vale em dia nenhum dele.
            const substituida =
              proxima?.vigenciaInicio != null && proxima.vigenciaInicio <= periodo.primeiroDia;

            return (
              <li key={vigencia.id}>
                {editando === vigencia.id ? (
                  <div className="bg-muted/40 p-3">
                    <VigenciaForm
                      funcaoId={funcaoId}
                      turma={turma}
                      vigencia={vigencia}
                      vigenciasDaFuncao={vigenciasDaFuncao}
                      periodo={periodo}
                      aoFechar={() => setEditando(null)}
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditando(vigencia.id)}
                    className={cn(
                      "hover:bg-accent/60 flex w-full flex-col gap-0.5 px-3 py-2 text-left",
                      substituida && "text-muted-foreground",
                    )}
                  >
                    <span>
                      <span className="text-muted-foreground">
                        {vigencia.vigenciaInicio
                          ? `A partir de ${formatarData(vigencia.vigenciaInicio)}`
                          : "Desde sempre"}
                        {" · "}
                      </span>
                      <span className={cn(!substituida && "font-medium")}>
                        {rotuloDaVigencia(vigencia).replace("-", "–")}
                      </span>
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {substituida
                        ? "Substituída antes deste período"
                        : `Folga no dia ${vigencia.folgas.join(" e ")} do ciclo${
                            vigencia.inicioCiclo
                              ? ` · dia 1 em ${formatarData(vigencia.inicioCiclo)}`
                              : ""
                          }`}
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {editando === "nova" ? (
        <div className="bg-muted/40 rounded-lg border p-3">
          <VigenciaForm
            funcaoId={funcaoId}
            turma={turma}
            vigenciasDaFuncao={vigenciasDaFuncao}
            periodo={periodo}
            aoFechar={() => setEditando(null)}
          />
        </div>
      ) : vigencias.length === 0 ? (
        <div className="text-aviso flex items-center justify-between gap-3 rounded-lg border border-dashed px-3 py-2.5">
          <span>Sem escala definida — a faixa nasce em branco na grade.</span>
          <Button type="button" variant="outline" size="sm" onClick={() => setEditando("nova")}>
            <Plus aria-hidden />
            Definir a escala
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => setEditando("nova")}
        >
          <Plus aria-hidden />
          Mudança de escala a partir de uma data
        </Button>
      )}
    </section>
  );
}

/** `YYYY-MM-DD` mais ou menos `n` dias, contado inteiro em UTC como em `diaSeguinte()`. */
function somarDias(data: string, n: number) {
  const dia = new Date(`${data}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() + n);
  return dia.toISOString().slice(0, 10);
}

/**
 * Uma vigencia — a existente (com `vigencia`) ou a nova.
 *
 * Campos controlados, porque a faixa de previa acompanha cada clique. O envio
 * monta o `FormData` a mao (`onSubmit` + `startTransition`), como em
 * movimentacoes: com `<form action>` o React resetaria o formulario depois da
 * action, e a recusa levaria junto o que foi digitado. Os nomes dos campos sao
 * os de sempre, entao `salvarVigencia` nao muda.
 */
function VigenciaForm({
  funcaoId,
  turma,
  vigencia,
  vigenciasDaFuncao,
  periodo,
  aoFechar,
}: {
  funcaoId: string;
  turma: FuncaoTurma;
  vigencia?: VigenciaDoCiclo;
  vigenciasDaFuncao: readonly VigenciaDoCiclo[];
  periodo: PeriodoDaPrevia;
  aoFechar: () => void;
}) {
  const [estado, formAction, pendente] = useActionState(salvarVigencia, estadoInicialVigencia);

  const [vigenciaInicio, setVigenciaInicio] = useState(vigencia?.vigenciaInicio ?? "");
  const [ciclo, setCiclo] = useState<Ciclo>({
    diasCiclo: vigencia?.diasCiclo ?? 2,
    folgas: [...(vigencia?.folgas ?? [2])],
  });
  const [entrada, setEntrada] = useState(vigencia?.entrada ?? "06:00");
  const [saida, setSaida] = useState(vigencia?.saida ?? "18:00");
  const [inicioCiclo, setInicioCiclo] = useState(vigencia?.inicioCiclo ?? "");

  // Fechar e gesto do pai; como efeito de evento, a funcao nova que ele passa a
  // cada render nao reexecuta o aviso.
  const fechar = useEffectEvent(aoFechar);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
      fechar();
    } else if (estado.status === "error" && !estado.erros) {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  const folgas = [...ciclo.folgas].sort((a, b) => a - b);
  const cicloValido = folgas.length < ciclo.diasCiclo && entrada && saida;
  // O dia em que a posicao 1 cai quando o campo fica em branco — o mesmo de
  // `ancoraDaVigencia()`.
  const ancoraPadrao = vigenciaInicio || periodo.primeiroDia;

  const rascunho: VigenciaDoCiclo = {
    id: vigencia?.id ?? "rascunho",
    turma,
    vigenciaInicio: vigenciaInicio || null,
    diasCiclo: ciclo.diasCiclo,
    folgas,
    entrada,
    saida,
    inicioCiclo: inicioCiclo || null,
  };
  const daTurma = vigenciasDaFuncao.filter(
    (atual) => atual.turma === turma && atual.id !== vigencia?.id,
  );
  const outra = TURMAS.find((atual) => atual.id !== turma)!;
  const daOutra = vigenciasDaFuncao.filter((atual) => atual.turma === outra.id);

  function alternarFolga(dia: number) {
    setCiclo((atual) => ({
      ...atual,
      folgas: atual.folgas.includes(dia)
        ? atual.folgas.filter((marcado) => marcado !== dia)
        : [...atual.folgas, dia],
    }));
  }

  function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    startTransition(() => formAction(dados));
  }

  const erro = (campo: keyof NonNullable<typeof estado.erros>) => estado.erros?.[campo]?.[0];
  const id = (campo: string) => `${vigencia?.id ?? `nova-${turma}`}-${campo}`;

  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <input type="hidden" name="funcaoId" value={funcaoId} />
      <input type="hidden" name="vigenciaId" value={vigencia?.id ?? ""} />
      <input type="hidden" name="turma" value={turma} />
      <input type="hidden" name="diasCiclo" value={ciclo.diasCiclo} />
      <input type="hidden" name="folgas" value={folgas.join(" ")} />

      <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-3">
        <Campo rotulo="Vale a partir de" id={id("vigenciaInicio")} erro={erro("vigenciaInicio")}>
          <Input
            id={id("vigenciaInicio")}
            name="vigenciaInicio"
            type="date"
            value={vigenciaInicio}
            onChange={(evento) => setVigenciaInicio(evento.target.value)}
            aria-invalid={Boolean(erro("vigenciaInicio"))}
          />
        </Campo>
        <Campo rotulo="Entrada" id={id("entrada")} erro={erro("entrada")}>
          <Input
            id={id("entrada")}
            name="entrada"
            type="time"
            value={entrada}
            onChange={(evento) => setEntrada(evento.target.value)}
            aria-invalid={Boolean(erro("entrada"))}
          />
        </Campo>
        <Campo rotulo="Saída" id={id("saida")} erro={erro("saida")}>
          <Input
            id={id("saida")}
            name="saida"
            type="time"
            value={saida}
            onChange={(evento) => setSaida(evento.target.value)}
            aria-invalid={Boolean(erro("saida"))}
          />
        </Campo>
        {vigenciaInicio ? null : (
          <p className="text-muted-foreground col-span-3 -mt-1 text-xs">
            Sem data: vale desde sempre, até a próxima mudança.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <ModelosDoCiclo ciclo={ciclo} maximo={62} aoMudar={setCiclo} />
        <QuadradinhosDoCiclo
          ciclo={ciclo}
          aoClicar={alternarFolga}
          descreverClique={(_, folga) => (folga ? "Clique para trabalho." : "Clique para folga.")}
        />
        {erro("diasCiclo") || erro("folgas") ? (
          <p className="text-destructive text-xs">{erro("diasCiclo") ?? erro("folgas")}</p>
        ) : (
          <p className="text-muted-foreground text-xs">
            Clique no dia para trocar entre trabalho e folga.
          </p>
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id("inicioCiclo")}>Dia 1 do ciclo cai em</Label>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            aria-label="Um dia antes"
            onClick={() => setInicioCiclo(somarDias(inicioCiclo || ancoraPadrao, -1))}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Input
            id={id("inicioCiclo")}
            name="inicioCiclo"
            type="date"
            className="w-40"
            value={inicioCiclo}
            onChange={(evento) => setInicioCiclo(evento.target.value)}
            aria-invalid={Boolean(erro("inicioCiclo"))}
          />
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            aria-label="Um dia depois"
            onClick={() => setInicioCiclo(somarDias(inicioCiclo || ancoraPadrao, 1))}
          >
            <ChevronRight aria-hidden />
          </Button>
          {inicioCiclo ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => setInicioCiclo("")}>
              Limpar
            </Button>
          ) : null}
        </div>
        {erro("inicioCiclo") ? (
          <p className="text-destructive text-xs">{erro("inicioCiclo")}</p>
        ) : inicioCiclo ? null : (
          <p className="text-muted-foreground text-xs">
            Em branco: {formatarData(ancoraPadrao)}
            {vigenciaInicio ? ", o dia em que passa a valer." : ", o 1º dia da competência."}
          </p>
        )}
      </div>

      <div className="bg-background rounded-md border p-2">
        <FaixaDaCompetencia
          periodo={periodo}
          turmas={[
            {
              rotulo: rotuloDaTurma(turma),
              vigencias: cicloValido ? [...daTurma, rascunho] : daTurma,
              rascunho: true,
            },
            ...(daOutra.length > 0 ? [{ rotulo: outra.rotulo, vigencias: daOutra }] : []),
          ]}
        />
      </div>

      <div className="flex items-center gap-2">
        {vigencia ? <RemoverVigencia vigenciaId={vigencia.id} /> : null}
        <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={aoFechar}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" disabled={pendente}>
          {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
          Gravar vigência
        </Button>
      </div>
    </form>
  );
}

function Campo({
  rotulo,
  id,
  erro,
  children,
}: {
  rotulo: string;
  id: string;
  erro?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {erro ? <p className="text-destructive text-xs">{erro}</p> : null}
    </div>
  );
}

/**
 * Remover pede segundo clique: a vigencia removida muda o previsto da grade
 * inteira dessa turma. Fica dentro do formulario da vigencia, mas envia sozinha
 * — sem `<form>` aninhado, pela action chamada a mao.
 */
function RemoverVigencia({ vigenciaId }: { vigenciaId: string }) {
  const [estado, formAction, pendente] = useActionState(removerVigencia, estadoInicialVigencia);
  const [confirmando, setConfirmando] = useState(false);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    } else if (estado.status === "error") {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  function remover() {
    if (!confirmando) {
      setConfirmando(true);
      return;
    }

    const dados = new FormData();
    dados.set("vigenciaId", vigenciaId);
    startTransition(() => formAction(dados));
  }

  return (
    <Button
      type="button"
      size="sm"
      variant={confirmando ? "destructive" : "ghost"}
      className={cn(!confirmando && "text-destructive")}
      disabled={pendente}
      onClick={remover}
      onBlur={() => setConfirmando(false)}
    >
      {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
      {confirmando ? "Remover mesmo?" : "Remover"}
    </Button>
  );
}
