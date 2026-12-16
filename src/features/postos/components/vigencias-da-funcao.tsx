"use client";

import { ChevronLeft, ChevronRight, LoaderCircle, Plus } from "lucide-react";
import { startTransition, useActionState, useEffect, useEffectEvent, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FuncaoTurma } from "@/db/schema";
import { formatarData } from "@/features/competencias/periodo";
import { CampoEscala } from "@/features/escalas/components/campo-escala";
import { formatarHoras } from "@/lib/horas";
import type { EscalaParaAtribuicao } from "@/features/escalas/types";
import { removerVigencia, salvarVigencia } from "@/features/postos/actions";
import { estadoInicialVigencia, type PeriodoDaPrevia } from "@/features/postos/types";
import {
  detalheDaEscala,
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
 * ("Desde sempre · Zeladoria 5x2 · 5x2 · 07:00-17:00"), a substituida apagada. Clicar abre a
 * linha para edicao, uma por vez; embaixo, "Mudança de escala a partir de uma
 * data". A contraescala sem vigencia nenhuma e um estado vazio com o botao de
 * adicionar.
 */
export function VigenciasDaTurma({
  funcaoId,
  turma,
  vigenciasDaFuncao,
  escalas,
  periodo,
  abrirNova = false,
}: {
  funcaoId: string;
  turma: FuncaoTurma;
  /** As das duas turmas: a outra aparece na previa, para comparar. */
  vigenciasDaFuncao: readonly VigenciaDoCiclo[];
  /** As escalas ativas, que a vigencia escolhe. */
  escalas: readonly EscalaParaAtribuicao[];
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
                      escalas={escalas}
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
                      <span
                        className={cn(
                          !substituida && "font-medium",
                          !vigencia.escala && !substituida && "text-aviso",
                        )}
                      >
                        {rotuloDaVigencia(vigencia)}
                      </span>
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {substituida
                        ? "Substituída antes deste período"
                        : vigencia.escala
                          ? `${detalheDaEscala(vigencia.escala).replace("-", "–")}${
                              vigencia.inicioCiclo
                                ? ` · dia 1 em ${formatarData(vigencia.inicioCiclo)}`
                                : ""
                            }`
                          : vigencia.anterior
                            ? `Antes: ${vigencia.anterior.replace("-", "–")} — escolha a escala`
                            : "Escolha a escala — sem ela, estes dias saem sem previsto"}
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
            escalas={escalas}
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
 * A vigencia so escolhe **qual escala cadastrada** a turma segue e a partir de
 * quando: ciclo, horario, intervalo, marcacoes e os dias ajustados (a sexta de
 * 8 horas) sao da escala, e se editam em Escalas. Campos controlados, porque a
 * faixa de previa acompanha cada escolha. O envio monta o `FormData` a mao
 * (`onSubmit` + `startTransition`), como em movimentacoes: com `<form action>`
 * o React resetaria o formulario depois da action, e a recusa levaria junto o
 * que foi escolhido.
 */
function VigenciaForm({
  funcaoId,
  turma,
  vigencia,
  vigenciasDaFuncao,
  escalas,
  periodo,
  aoFechar,
}: {
  funcaoId: string;
  turma: FuncaoTurma;
  vigencia?: VigenciaDoCiclo;
  vigenciasDaFuncao: readonly VigenciaDoCiclo[];
  escalas: readonly EscalaParaAtribuicao[];
  periodo: PeriodoDaPrevia;
  aoFechar: () => void;
}) {
  const [estado, formAction, pendente] = useActionState(salvarVigencia, estadoInicialVigencia);

  const [vigenciaInicio, setVigenciaInicio] = useState(vigencia?.vigenciaInicio ?? "");
  const [escalaId, setEscalaId] = useState(vigencia?.escala?.id ?? "");
  const [inicioCiclo, setInicioCiclo] = useState(vigencia?.inicioCiclo ?? "");

  // A escala gravada vale mesmo desativada: corrigir a data de uma vigencia
  // antiga nao pode esbarrar num cadastro que nao tem nada a ver com isso.
  const opcoes =
    vigencia?.escala && !escalas.some((escala) => escala.id === vigencia.escala?.id)
      ? [...escalas, vigencia.escala]
      : escalas;
  const escala = opcoes.find((atual) => atual.id === escalaId) ?? null;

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

  // O dia em que a posicao 1 cai quando o campo fica em branco — o mesmo de
  // `ancoraDaVigencia()`.
  const ancoraPadrao = vigenciaInicio || periodo.primeiroDia;

  const rascunho: VigenciaDoCiclo = {
    id: vigencia?.id ?? "rascunho",
    turma,
    vigenciaInicio: vigenciaInicio || null,
    inicioCiclo: inicioCiclo || null,
    escala,
    anterior: null,
  };
  const daTurma = vigenciasDaFuncao.filter(
    (atual) => atual.turma === turma && atual.id !== vigencia?.id,
  );
  const outra = TURMAS.find((atual) => atual.id !== turma)!;
  const daOutra = vigenciasDaFuncao.filter((atual) => atual.turma === outra.id);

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

      <div className="grid grid-cols-[1.6fr_1fr] items-start gap-3">
        <CampoEscala
          escalas={opcoes}
          id={id("escalaId")}
          name="escalaId"
          defaultValue={escalaId}
          rotuloVazio="Selecione a escala"
          erro={erro("escalaId")}
          aoMudar={setEscalaId}
        />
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
        <div className="text-muted-foreground -mt-1 text-xs">
          {escala ? (
            <ResumoDaEscala escala={escala} />
          ) : vigencia?.anterior ? (
            <span className="text-aviso">
              Antes das escalas cadastradas: {vigencia.anterior.replace("-", "–")}.
            </span>
          ) : (
            "Ciclo, horário e dias ajustados vêm da escala."
          )}
        </div>
        {vigenciaInicio ? null : (
          <p className="text-muted-foreground -mt-1 text-xs">
            Sem data: vale desde sempre, até a próxima mudança.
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
              vigencias: [...daTurma, rascunho],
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

/**
 * O que a escala escolhida traz, numa linha: o padrao, o intervalo e quantos
 * dias do ciclo fogem dele. E o que a vigencia deixou de declarar por conta
 * propria — dito ao lado do campo, para ninguem precisar abrir Escalas.
 */
function ResumoDaEscala({ escala }: { escala: EscalaParaAtribuicao }) {
  const partes = [detalheDaEscala(escala).replace("-", "–")];

  if (escala.intrajornadaMinutos > 0) {
    partes.push(`intervalo ${formatarHoras(escala.intrajornadaMinutos)}`);
  }

  if (escala.excecoes.length > 0) {
    partes.push(
      escala.excecoes.length === 1 ? "1 dia ajustado" : `${escala.excecoes.length} dias ajustados`,
    );
  }

  return <span>{partes.join(" · ")}</span>;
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
