"use client";

import { Trash2 } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Confirmacao } from "@/components/confirmacao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { FuncaoTurma } from "@/db/schema";
import type { EventoDaGrade } from "@/features/eventos/types";
import { definirPessoasDaFuncao, removerLinha } from "@/features/preenchimento/actions";
import { dentroDoPeriodo, TURMAS, vigenciaDoDia } from "@/features/preenchimento/previsto";
import {
  estadoInicialLinha,
  type GrupoDaGrade,
  type LinhaDaGrade,
  type LinhaState,
} from "@/features/preenchimento/types";
import { nomeParaExibir } from "@/lib/nome";
import { cn } from "@/lib/utils";

/** O que o painel grava: a linha inteira, como `definirPessoasDaFuncao` espera. */
type Escolha = {
  turma: FuncaoTurma;
  /** `""` = a sigla da funcao. */
  eventoTrabalhoId: string;
  horaEntrada: string;
  horaSaida: string;
  observacao: string;
  /** `YYYY-MM-DD`; vazio = desde o primeiro dia da competencia. */
  inicio: string;
  /** `YYYY-MM-DD`; vazio = ate o ultimo dia. */
  fim: string;
};

function escolhaGravada(linha: LinhaDaGrade): Escolha {
  return {
    turma: linha.turma,
    eventoTrabalhoId: linha.eventoTrabalhoId ?? "",
    horaEntrada: linha.horario?.entrada ?? "",
    horaSaida: linha.horario?.saida ?? "",
    observacao: linha.observacao ?? "",
    inicio: linha.periodo.inicio ?? "",
    fim: linha.periodo.fim ?? "",
  };
}

/** O que de fato iria para a action: sem sigla propria, o horario nao conta. */
function assinatura(escolha: Escolha) {
  return JSON.stringify([
    escolha.turma,
    escolha.eventoTrabalhoId,
    escolha.eventoTrabalhoId ? escolha.horaEntrada : "",
    escolha.eventoTrabalhoId ? escolha.horaSaida : "",
    escolha.observacao.trim(),
    escolha.inicio,
    escolha.fim,
  ]);
}

/**
 * A pessoa da grade, aberta pelo nome: turma, sigla do previsto, observacao do
 * mes, o resumo do mes e "Retirar do posto…". Substitui a aba Pessoas.
 *
 * **Grava ao alterar**, uma linha por vez, pela mesma `definirPessoasDaFuncao()`
 * da aba antiga: turma e sigla no clique, horario e observacao ao sair do
 * campo. A action chama `refresh()`, entao a grade atras ja mostra o previsto
 * novo — e por isso a montagem da alternancia se confere olhando a propria
 * grade, e nao uma previa a parte.
 */
export function PainelDaPessoa({
  aberta,
  aoFechar,
  competenciaId,
  dias,
  hoje,
  eventosDeTrabalho,
}: {
  aberta: { linha: LinhaDaGrade; grupo: GrupoDaGrade } | null;
  aoFechar: () => void;
  competenciaId: string;
  dias: readonly string[];
  hoje: string;
  eventosDeTrabalho: readonly EventoDaGrade[];
}) {
  return (
    <Sheet open={aberta !== null} onOpenChange={(proximo) => (proximo ? null : aoFechar())}>
      <SheetContent className="w-[400px] gap-0 sm:max-w-[400px]">
        {aberta ? (
          // `key` com o gravado: a leitura nova depois de gravar remonta os
          // campos com o que o servidor guardou.
          <Conteudo
            key={`${aberta.linha.id}:${JSON.stringify(escolhaGravada(aberta.linha))}`}
            linha={aberta.linha}
            grupo={aberta.grupo}
            competenciaId={competenciaId}
            dias={dias}
            hoje={hoje}
            eventosDeTrabalho={eventosDeTrabalho}
            aoRetirar={aoFechar}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Conteudo({
  linha,
  grupo,
  competenciaId,
  dias,
  hoje,
  eventosDeTrabalho,
  aoRetirar,
}: {
  linha: LinhaDaGrade;
  grupo: GrupoDaGrade;
  competenciaId: string;
  dias: readonly string[];
  hoje: string;
  eventosDeTrabalho: readonly EventoDaGrade[];
  aoRetirar: () => void;
}) {
  const [escolha, setEscolha] = useState(() => escolhaGravada(linha));
  const gravada = useRef(escolhaGravada(linha));
  const [confirmando, setConfirmando] = useState(false);

  const [estado, gravar, gravando] = useActionState(definirPessoasDaFuncao, estadoInicialLinha);
  const [, retirar, retirando] = useActionState(async (anterior: LinhaState, dados: FormData) => {
    const resposta = await removerLinha(anterior, dados);

    if (resposta.status === "success") {
      toast.success(resposta.mensagem);
      setConfirmando(false);
      aoRetirar();
    } else {
      toast.error(resposta.mensagem);
    }

    return resposta;
  }, estadoInicialLinha);

  useEffect(() => {
    if (estado.status === "error") {
      toast.error(estado.mensagem);
      setEscolha(gravada.current);
    }
  }, [estado]);

  /** Grava a linha inteira com a mudanca, se ela mudou alguma coisa. */
  function mudar(mudanca: Partial<Escolha>) {
    const proxima = { ...escolha, ...mudanca };
    setEscolha(proxima);

    // Com sigla propria, o horario so vai quando os dois campos estao
    // preenchidos: a action recusaria um sem o outro.
    const horario = proxima.eventoTrabalhoId
      ? { entrada: proxima.horaEntrada, saida: proxima.horaSaida }
      : { entrada: "", saida: "" };

    if (Boolean(horario.entrada) !== Boolean(horario.saida)) {
      return;
    }

    // O fim antes do inicio seria recusado; espera a outra ponta ser corrigida.
    if (proxima.inicio && proxima.fim && proxima.inicio > proxima.fim) {
      return;
    }

    if (assinatura(proxima) === assinatura(gravada.current)) {
      return;
    }

    const dados = new FormData();
    dados.set("competenciaId", competenciaId);
    dados.set("linhaId", linha.id);
    dados.set("turma", proxima.turma);
    dados.set("eventoTrabalhoId", proxima.eventoTrabalhoId);
    dados.set("horaEntrada", horario.entrada);
    dados.set("horaSaida", horario.saida);
    dados.set("observacao", proxima.observacao.trim());
    dados.set("inicio", proxima.inicio);
    dados.set("fim", proxima.fim);
    startTransition(() => gravar(dados));
  }

  const usaContraescala = grupo.vigencias.some((vigencia) => vigencia.turma === "contraescala");

  /*
    As siglas que fazem sentido no previsto de um periodo inteiro: as de
    trabalho que nao pedem detalhe de dia — mesma conta da aba antiga.
  */
  const siglasOferecidas = eventosDeTrabalho.filter(
    (evento) =>
      evento.codigo !== grupo.siglas?.trabalho.codigo &&
      !evento.exigePessoa &&
      !evento.exigeDestino &&
      !evento.exigeDiaTrabalhado,
  );

  // O resumo do mes ate hoje: o previsto de trabalho e o que o realizado ja diz.
  const ateHoje = dias.filter((data) => data <= hoje && dentroDoPeriodo(data, linha.periodo));
  const previstosDeTrabalho = ateHoje.filter(
    (data) => linha.previsto[data]?.natureza === "trabalho",
  ).length;
  const preenchidos = ateHoje.filter((data) => linha.realizado[data]).length;
  const vigente =
    dias.length > 0
      ? vigenciaDoDia(
          dias[dias.length - 1],
          grupo.vigencias.filter((vigencia) => vigencia.turma === escolha.turma),
        )
      : null;

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>{nomeParaExibir(linha.nome)}</SheetTitle>
        <SheetDescription>
          {[
            linha.identificacao,
            linha.freelancer ? "Freelancer" : null,
            linha.semEfetivo ? "Vaga sem efetivo" : null,
            grupo.funcaoNome,
          ]
            .filter(Boolean)
            .join(" · ")}
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {usaContraescala ? (
          <div className="space-y-1.5">
            <span className="text-sm font-medium">Turma</span>
            <div role="radiogroup" aria-label="Turma" className="bg-muted flex rounded-lg p-0.5">
              {TURMAS.map((turma) => {
                const marcada = escolha.turma === turma.id;

                return (
                  <button
                    key={turma.id}
                    type="button"
                    role="radio"
                    aria-checked={marcada}
                    disabled={gravando}
                    onClick={() => mudar({ turma: turma.id })}
                    className={cn(
                      "focus-visible:ring-ring/50 flex-1 rounded-md px-2 py-1 text-sm outline-none focus-visible:ring-3",
                      marcada
                        ? "bg-background text-foreground font-medium shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {turma.rotulo}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="pessoa-sigla">Sigla do previsto</Label>
          <NativeSelect
            id="pessoa-sigla"
            value={escolha.eventoTrabalhoId}
            disabled={gravando}
            onChange={(evento) => {
              const eventoTrabalhoId = evento.target.value;
              // Sigla propria sem horario ainda: sugere o turno do outro lado do
              // relogio (o 18:00-06:00 de uma portaria 06:00-18:00).
              const sugestao =
                eventoTrabalhoId && !escolha.horaEntrada && !escolha.horaSaida && vigente?.escala
                  ? { horaEntrada: vigente.escala.saida, horaSaida: vigente.escala.entrada }
                  : {};
              mudar({ eventoTrabalhoId, ...sugestao });
            }}
          >
            <option value="">
              {grupo.siglas ? `${grupo.siglas.trabalho.codigo} (da função)` : "Da função"}
            </option>
            {siglasOferecidas.map((evento) => (
              <option key={evento.id} value={evento.id}>
                {evento.codigo} — {evento.rotulo}
              </option>
            ))}
            {linha.eventoTrabalhoId &&
            !siglasOferecidas.some((evento) => evento.id === linha.eventoTrabalhoId) ? (
              <option value={linha.eventoTrabalhoId}>
                {eventosDeTrabalho.find((evento) => evento.id === linha.eventoTrabalhoId)?.codigo ??
                  "(sigla desativada)"}
              </option>
            ) : null}
          </NativeSelect>
          {escolha.eventoTrabalhoId ? (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1.5">
                <Label htmlFor="pessoa-entrada" className="text-muted-foreground text-xs">
                  Entrada
                </Label>
                <Input
                  id="pessoa-entrada"
                  type="time"
                  value={escolha.horaEntrada}
                  onChange={(evento) =>
                    setEscolha({ ...escolha, horaEntrada: evento.target.value })
                  }
                  onBlur={() => mudar({})}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pessoa-saida" className="text-muted-foreground text-xs">
                  Saída
                </Label>
                <Input
                  id="pessoa-saida"
                  type="time"
                  value={escolha.horaSaida}
                  onChange={(evento) => setEscolha({ ...escolha, horaSaida: evento.target.value })}
                  onBlur={() => mudar({})}
                />
              </div>
            </div>
          ) : vigente?.escala ? (
            <p className="text-muted-foreground text-xs">
              {vigente.escala.entrada}–{vigente.escala.saida}, o horário da escala{" "}
              {vigente.escala.nome}.
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="pessoa-observacao">Observação do mês</Label>
          <Textarea
            id="pessoa-observacao"
            rows={2}
            maxLength={200}
            value={escolha.observacao}
            onChange={(evento) => setEscolha({ ...escolha, observacao: evento.target.value })}
            onBlur={() => mudar({})}
            placeholder="Férias de 01/10 a 30/10..."
          />
        </div>

        {/* O periodo da linha: quem chegou no meio do mes, a vaga que alguem
            assumiu. Fora dele os dias ficam hachurados na grade, sem previsto e
            sem clique. */}
        <div className="space-y-1.5">
          <span className="text-sm font-medium">Período na escala</span>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pessoa-inicio" className="text-muted-foreground text-xs">
                Desde
              </Label>
              <Input
                id="pessoa-inicio"
                type="date"
                min={dias[0]}
                max={escolha.fim || dias[dias.length - 1]}
                value={escolha.inicio}
                disabled={gravando}
                onChange={(evento) => mudar({ inicio: evento.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pessoa-fim" className="text-muted-foreground text-xs">
                Até
              </Label>
              <Input
                id="pessoa-fim"
                type="date"
                min={escolha.inicio || dias[0]}
                max={dias[dias.length - 1]}
                value={escolha.fim}
                disabled={gravando}
                onChange={(evento) => mudar({ fim: evento.target.value })}
              />
            </div>
          </div>
          <p className="text-muted-foreground text-xs">
            {escolha.inicio || escolha.fim
              ? "Fora do período os dias ficam hachurados, sem previsto."
              : "Em branco: a competência inteira. Preencha o “Até” para encerrar."}
          </p>
        </div>

        <dl className="bg-muted/40 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-md px-3 py-2 text-sm">
          <dt className="text-muted-foreground">Dias de trabalho previstos até hoje</dt>
          <dd className="text-right tabular-nums">{previstosDeTrabalho}</dd>
          <dt className="text-muted-foreground">Dias preenchidos até hoje</dt>
          <dd className="text-right tabular-nums">
            {preenchidos} de {ateHoje.length}
          </dd>
        </dl>

        <p className="text-muted-foreground text-xs">
          {gravando ? "Gravando…" : "Salva ao alterar."}
        </p>
      </div>

      <SheetFooter className="flex-row border-t">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive"
          onClick={() => setConfirmando(true)}
        >
          <Trash2 aria-hidden />
          {linha.semEfetivo ? "Retirar a vaga…" : "Retirar do posto…"}
        </Button>
      </SheetFooter>

      <Confirmacao
        aberta={confirmando}
        aoMudar={setConfirmando}
        pergunta={`Retirar ${nomeParaExibir(linha.nome)} de ${grupo.funcaoNome}?`}
        consequencia="Os dias preenchidos desta linha saem junto. O cadastro da pessoa fica."
        verbo="Retirar"
        perigo
        pendente={retirando}
        aoConfirmar={() => {
          const dados = new FormData();
          dados.set("linhaId", linha.id);
          startTransition(() => retirar(dados));
        }}
      />
    </>
  );
}
