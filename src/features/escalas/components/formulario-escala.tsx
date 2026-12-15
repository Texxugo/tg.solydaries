"use client";

import { LoaderCircle, Minus, MoreHorizontal, Plus, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { ChipSituacao } from "@/components/chip-situacao";
import { Confirmacao } from "@/components/confirmacao";
import { Tecla } from "@/components/tecla";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { definirSituacaoEscala, salvarEscala } from "@/features/escalas/actions";
import {
  duracaoEmMinutos,
  ehHoraValida,
  formatarHora,
  rotuloDoCiclo,
} from "@/features/escalas/jornada";
import {
  ROTA_ESCALAS,
  estadoInicialSalvarEscala,
  estadoInicialSituacao,
  type EscalaResumo,
} from "@/features/escalas/types";
import { formatarHoras, horasParaCampo, lerHoras } from "@/lib/horas";
import { cn } from "@/lib/utils";

const ID_DO_FORMULARIO = "form-escala";

/** Os ciclos mais comuns, a um clique. As 12 horas do 12x36 estao no horario. */
const MODELOS: { rotulo: string; diasCiclo: number; folgas: number[] }[] = [
  { rotulo: "5x2", diasCiclo: 7, folgas: [6, 7] },
  { rotulo: "6x1", diasCiclo: 7, folgas: [7] },
  { rotulo: "12x36", diasCiclo: 2, folgas: [2] },
  { rotulo: "4x2", diasCiclo: 6, folgas: [5, 6] },
  { rotulo: "5x1", diasCiclo: 6, folgas: [6] },
];

/** A jornada de um dia como os campos a mostram: tudo texto. */
type JornadaEmTexto = {
  entrada: string;
  saida: string;
  intrajornada: string;
  marcacoes: string;
  extras: string;
};

function liquidaEmMinutos(jornada: JornadaEmTexto): number | null {
  const intervalo = lerHoras(jornada.intrajornada);

  if (!ehHoraValida(jornada.entrada) || !ehHoraValida(jornada.saida) || intervalo === null) {
    return null;
  }

  if (formatarHora(jornada.entrada) === formatarHora(jornada.saida)) {
    return null;
  }

  return duracaoEmMinutos(jornada.entrada, jornada.saida) - intervalo;
}

function mesmoTexto(a: JornadaEmTexto, b: JornadaEmTexto) {
  return (
    a.entrada === b.entrada &&
    a.saida === b.saida &&
    (lerHoras(a.intrajornada) ?? a.intrajornada) === (lerHoras(b.intrajornada) ?? b.intrajornada) &&
    a.marcacoes === b.marcacoes &&
    (lerHoras(a.extras) ?? a.extras) === (lerHoras(b.extras) ?? b.extras)
  );
}

/**
 * Cadastro e edicao da escala num formulario so: identificacao, jornada padrao
 * e ciclo, com um Salvar na barra do topo (Ctrl+Enter). O ciclo se edita nos
 * quadradinhos: clicar num dia o abre — trabalho ou folga e, se trabalho, a
 * jornada daquele dia. Dia que difere do padrao ganha um ponto ambar.
 *
 * Tudo e controlado: o React reseta o formulario depois da action, e a recusa
 * precisa voltar com o que foi digitado. Os dias ajustados viajam em campos
 * escondidos; quem decide o que e excecao e a action, comparando com o padrao.
 */
export function FormularioEscala({ escala }: { escala: EscalaResumo | null }) {
  const [nome, setNome] = useState(escala?.nome ?? "");
  const [descricao, setDescricao] = useState(escala?.descricao ?? "");
  const [padrao, setPadrao] = useState<JornadaEmTexto>({
    entrada: escala?.entrada ?? "",
    saida: escala?.saida ?? "",
    intrajornada: escala ? horasParaCampo(escala.intrajornadaMinutos) : "1:00",
    marcacoes: String(escala?.marcacoesEsperadas ?? 4),
    extras: escala ? horasParaCampo(escala.horasExtrasMinutos) : "",
  });
  const [ciclo, setCiclo] = useState<{ diasCiclo: number; folgas: number[] }>({
    diasCiclo: escala?.diasCiclo ?? 7,
    folgas: escala?.folgas ?? [6, 7],
  });
  const [ajustes, setAjustes] = useState<Record<number, JornadaEmTexto>>(() =>
    Object.fromEntries(
      (escala?.excecoes ?? []).map((dia) => [
        dia.diaCiclo,
        {
          entrada: dia.entrada,
          saida: dia.saida,
          intrajornada: horasParaCampo(dia.intrajornadaMinutos),
          marcacoes: String(dia.marcacoesEsperadas),
          extras: horasParaCampo(dia.horasExtrasMinutos),
        },
      ]),
    ),
  );
  const [diaAberto, setDiaAberto] = useState<number | null>(null);
  const formulario = useRef<HTMLFormElement>(null);

  const [estado, formAction, pendente] = useActionState(salvarEscala, estadoInicialSalvarEscala);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    } else if (estado.status === "error") {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  // A recusa de um dia abre o primeiro dia recusado — senao o erro ficaria
  // escondido atras de um quadradinho. Ajuste no render, e nao em efeito.
  const [estadoVisto, setEstadoVisto] = useState(estado);

  if (estado !== estadoVisto) {
    setEstadoVisto(estado);
    const primeiro = Object.keys(estado.errosDosDias ?? {}).map(Number)[0];

    if (primeiro) {
      setDiaAberto(primeiro);
    }
  }

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Enter" && (evento.ctrlKey || evento.metaKey)) {
        evento.preventDefault();
        formulario.current?.requestSubmit();
      }
    }

    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  const trabalhados = Array.from({ length: ciclo.diasCiclo }, (_, i) => i + 1).filter(
    (dia) => !ciclo.folgas.includes(dia),
  );
  const ajustados = trabalhados.filter((dia) => ajustes[dia] && !mesmoTexto(ajustes[dia], padrao));
  const liquidaPadrao = liquidaEmMinutos(padrao);
  const horasDoCiclo = trabalhados.reduce<number | null>((soma, dia) => {
    const liquida = liquidaEmMinutos(ajustes[dia] ?? padrao);
    return soma === null || liquida === null ? null : soma + liquida;
  }, 0);

  function mudarCiclo(diasCiclo: number, folgas: number[]) {
    setCiclo({ diasCiclo, folgas });
    setAjustes((atuais) =>
      Object.fromEntries(
        Object.entries(atuais).filter(
          ([dia]) => Number(dia) <= diasCiclo && !folgas.includes(Number(dia)),
        ),
      ),
    );

    if (diaAberto !== null && diaAberto > diasCiclo) {
      setDiaAberto(null);
    }
  }

  function alternarFolga(dia: number, folga: boolean) {
    const folgas = folga
      ? [...ciclo.folgas, dia].sort((a, b) => a - b)
      : ciclo.folgas.filter((posicao) => posicao !== dia);
    mudarCiclo(ciclo.diasCiclo, folgas);
  }

  function mudarDia(dia: number, campo: keyof JornadaEmTexto, valor: string) {
    setAjustes((atuais) => ({ ...atuais, [dia]: { ...(atuais[dia] ?? padrao), [campo]: valor } }));
  }

  function voltarAoPadrao(dia: number) {
    setAjustes((atuais) => {
      const resto = { ...atuais };
      delete resto[dia];
      return resto;
    });
  }

  const erro = (campo: keyof NonNullable<typeof estado.erros>) => estado.erros?.[campo]?.[0];
  const modeloAtivo = MODELOS.find(
    (modelo) =>
      modelo.diasCiclo === ciclo.diasCiclo &&
      modelo.folgas.length === ciclo.folgas.length &&
      modelo.folgas.every((dia) => ciclo.folgas.includes(dia)),
  );
  const jornadaDoDia = diaAberto !== null ? (ajustes[diaAberto] ?? padrao) : null;
  const errosDoDia = diaAberto !== null ? estado.errosDosDias?.[diaAberto] : undefined;

  return (
    <>
      <BarraDaPagina
        trilha={[escala ? escala.nome : "Nova escala"]}
        acoes={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link href={ROTA_ESCALAS}>Cancelar</Link>
            </Button>
            <Button type="submit" form={ID_DO_FORMULARIO} size="sm" disabled={pendente}>
              {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
              Salvar
              <Tecla className="border-white/30 bg-white/15 text-white">Ctrl Enter</Tecla>
            </Button>
            {escala ? <MenuDaEscala escala={escala} /> : null}
          </>
        }
      />

      <div className="mx-auto flex w-full max-w-[1000px] items-start gap-8 px-6 pt-24 pb-16">
        <form
          id={ID_DO_FORMULARIO}
          ref={formulario}
          action={formAction}
          className="flex max-w-[720px] min-w-0 flex-1 flex-col gap-8"
        >
          {escala ? <input type="hidden" name="escalaId" value={escala.id} /> : null}

          <Secao titulo="Identificação">
            <Campo rotulo="Nome" id="nome" erro={erro("nome")}>
              <Input
                id="nome"
                name="nome"
                value={nome}
                onChange={(evento) => setNome(evento.target.value)}
                placeholder="Ex.: 12x36 diurno"
                aria-invalid={Boolean(erro("nome"))}
                autoFocus={!escala}
              />
            </Campo>
            <Campo rotulo="Descrição" id="descricao" erro={erro("descricao")}>
              <Textarea
                id="descricao"
                name="descricao"
                value={descricao}
                onChange={(evento) => setDescricao(evento.target.value)}
                rows={2}
                className="min-h-14"
              />
            </Campo>
          </Secao>

          <Secao titulo="Jornada padrão">
            <CamposDaJornada
              prefixo=""
              jornada={padrao}
              erros={{
                entrada: erro("entrada"),
                saida: erro("saida"),
                intrajornada: erro("intrajornadaMinutos"),
                marcacoes: erro("marcacoesEsperadas"),
                extras: erro("horasExtrasMinutos"),
              }}
              aoMudar={(campo, valor) => setPadrao((atual) => ({ ...atual, [campo]: valor }))}
            />
            <p className="text-muted-foreground tabular-nums">
              {liquidaPadrao !== null ? `${formatarHoras(liquidaPadrao)} de jornada` : "—"} ·{" "}
              {padrao.marcacoes || "?"} marcações por dia
            </p>
          </Secao>

          <Secao titulo="Ciclo">
            <input type="hidden" name="diasCiclo" value={ciclo.diasCiclo} />
            {ciclo.folgas.map((dia) => (
              <input key={dia} type="hidden" name="folgas" value={dia} />
            ))}
            {trabalhados
              .filter((dia) => ajustes[dia])
              .map((dia) => (
                <span key={dia} hidden>
                  <input type="hidden" name={`dia-${dia}-entrada`} value={ajustes[dia].entrada} />
                  <input type="hidden" name={`dia-${dia}-saida`} value={ajustes[dia].saida} />
                  <input
                    type="hidden"
                    name={`dia-${dia}-intrajornadaMinutos`}
                    value={ajustes[dia].intrajornada}
                  />
                  <input
                    type="hidden"
                    name={`dia-${dia}-marcacoesEsperadas`}
                    value={ajustes[dia].marcacoes}
                  />
                  <input
                    type="hidden"
                    name={`dia-${dia}-horasExtrasMinutos`}
                    value={ajustes[dia].extras}
                  />
                </span>
              ))}

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex gap-1" role="group" aria-label="Modelos de ciclo">
                {MODELOS.map((modelo) => (
                  <Button
                    key={modelo.rotulo}
                    type="button"
                    size="sm"
                    variant={modeloAtivo === modelo ? "secondary" : "ghost"}
                    className={cn(modeloAtivo === modelo && "ring-border ring-1")}
                    onClick={() => mudarCiclo(modelo.diasCiclo, modelo.folgas)}
                  >
                    {modelo.rotulo}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Dias no ciclo</span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Um dia a menos"
                  disabled={ciclo.diasCiclo <= 1}
                  onClick={() =>
                    mudarCiclo(
                      ciclo.diasCiclo - 1,
                      ciclo.folgas.filter((dia) => dia < ciclo.diasCiclo),
                    )
                  }
                >
                  <Minus aria-hidden />
                </Button>
                <span className="w-6 text-center font-medium tabular-nums">{ciclo.diasCiclo}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Um dia a mais"
                  disabled={ciclo.diasCiclo >= 60}
                  onClick={() => mudarCiclo(ciclo.diasCiclo + 1, ciclo.folgas)}
                >
                  <Plus aria-hidden />
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dias do ciclo">
              {Array.from({ length: ciclo.diasCiclo }, (_, indice) => {
                const dia = indice + 1;
                const folga = ciclo.folgas.includes(dia);
                const ajustado = ajustados.includes(dia);
                const comErro = Boolean(estado.errosDosDias?.[dia]);

                return (
                  <button
                    key={dia}
                    type="button"
                    onClick={() => setDiaAberto(diaAberto === dia ? null : dia)}
                    aria-pressed={diaAberto === dia}
                    aria-label={`Dia ${dia}: ${folga ? "folga" : "trabalho"}${ajustado ? ", ajustado" : ""}`}
                    className={cn(
                      "relative grid size-8 place-items-center rounded-md text-xs font-medium tabular-nums transition-colors",
                      folga
                        ? "border-input text-muted-foreground hover:bg-accent border"
                        : "bg-foreground/85 text-background hover:bg-foreground",
                      diaAberto === dia && "ring-primary ring-2 ring-offset-1",
                      comErro && "ring-destructive ring-2",
                    )}
                  >
                    {dia}
                    {ajustado ? (
                      <span className="bg-aviso ring-background absolute -top-0.5 -right-0.5 size-2 rounded-full ring-2" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {erro("folgas") || erro("diasCiclo") ? (
              <p className="text-destructive text-xs">{erro("folgas") ?? erro("diasCiclo")}</p>
            ) : null}

            {diaAberto !== null && jornadaDoDia ? (
              <div className="bg-muted/40 flex flex-col gap-3 rounded-lg border p-3">
                <div className="flex items-center gap-3">
                  <span className="font-medium">Dia {diaAberto}</span>
                  <div className="bg-muted flex rounded-md p-0.5" role="radiogroup">
                    {(["trabalho", "folga"] as const).map((tipo) => {
                      const ativo = ciclo.folgas.includes(diaAberto) === (tipo === "folga");

                      return (
                        <button
                          key={tipo}
                          type="button"
                          role="radio"
                          aria-checked={ativo}
                          onClick={() => alternarFolga(diaAberto, tipo === "folga")}
                          className={cn(
                            "h-6 rounded px-2.5 text-xs",
                            ativo ? "bg-background font-medium shadow-sm" : "text-muted-foreground",
                          )}
                        >
                          {tipo === "trabalho" ? "Trabalho" : "Folga"}
                        </button>
                      );
                    })}
                  </div>
                  {ajustados.includes(diaAberto) ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="ml-auto"
                      onClick={() => voltarAoPadrao(diaAberto)}
                    >
                      <RotateCcw aria-hidden />
                      Voltar ao padrão
                    </Button>
                  ) : null}
                </div>

                {ciclo.folgas.includes(diaAberto) ? (
                  <p className="text-muted-foreground">Dia de folga: sem jornada.</p>
                ) : (
                  <CamposDaJornada
                    prefixo={`dia-${diaAberto}-`}
                    jornada={jornadaDoDia}
                    erros={{
                      entrada: errosDoDia?.entrada?.[0],
                      saida: errosDoDia?.saida?.[0],
                      intrajornada: errosDoDia?.intrajornadaMinutos?.[0],
                      marcacoes: errosDoDia?.marcacoesEsperadas?.[0],
                      extras: errosDoDia?.horasExtrasMinutos?.[0],
                    }}
                    aoMudar={(campo, valor) => mudarDia(diaAberto, campo, valor)}
                    semNome
                  />
                )}
              </div>
            ) : null}

            <p className="text-muted-foreground">
              {rotuloDoCiclo(ciclo)} · {trabalhados.length}{" "}
              {trabalhados.length === 1 ? "dia" : "dias"} de trabalho, {ciclo.folgas.length} de
              folga
              {ajustados.length > 0
                ? ` · ${ajustados.length} ${ajustados.length === 1 ? "ajustado" : "ajustados"}`
                : ""}
            </p>
          </Secao>
        </form>

        <aside className="bg-card sticky top-6 flex w-60 shrink-0 flex-col gap-4 rounded-lg border p-4">
          <Dado rotulo="Em uso">
            {escala
              ? escala.emUso === 0
                ? "Ninguém usa"
                : `${escala.emUso} ${escala.emUso === 1 ? "funcionário" : "funcionários"}`
              : "Escala nova"}
          </Dado>
          <Dado rotulo="Situação">
            <ChipSituacao tom={escala && !escala.ativa ? "neutro" : "ok"}>
              {escala && !escala.ativa ? "Inativa" : "Ativa"}
            </ChipSituacao>
          </Dado>
          <Dado rotulo="Horas do ciclo">
            <span className="tabular-nums">
              {horasDoCiclo !== null ? formatarHoras(horasDoCiclo) : "—"}
            </span>
            <span className="text-muted-foreground">
              {" "}
              em {ciclo.diasCiclo} {ciclo.diasCiclo === 1 ? "dia" : "dias"}
            </span>
          </Dado>
        </aside>
      </div>
    </>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

function Campo({
  rotulo,
  id,
  erro,
  className,
  children,
}: {
  rotulo: string;
  id: string;
  erro?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {erro ? <p className="text-destructive text-xs">{erro}</p> : null}
    </div>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-muted-foreground text-xs">{rotulo}</span>
      <div>{children}</div>
    </div>
  );
}

/**
 * Os cinco campos de uma jornada. Na jornada padrao eles tem `name` e vao no
 * envio; no dia aberto do ciclo (`semNome`) sao so a interface — o que viaja
 * sao os campos escondidos do dia, que existem mesmo com o dia fechado.
 */
function CamposDaJornada({
  prefixo,
  jornada,
  erros,
  aoMudar,
  semNome = false,
}: {
  prefixo: string;
  jornada: JornadaEmTexto;
  erros: Partial<Record<keyof JornadaEmTexto, string>>;
  aoMudar: (campo: keyof JornadaEmTexto, valor: string) => void;
  semNome?: boolean;
}) {
  const nome = (campo: string) => (semNome ? undefined : campo);
  const id = (campo: string) => `${prefixo || "padrao-"}${campo}`;

  return (
    <div className="grid grid-cols-5 gap-3">
      <Campo rotulo="Entrada" id={id("entrada")} erro={erros.entrada}>
        <Input
          id={id("entrada")}
          name={nome("entrada")}
          type="time"
          value={jornada.entrada}
          onChange={(evento) => aoMudar("entrada", evento.target.value)}
          aria-invalid={Boolean(erros.entrada)}
        />
      </Campo>
      <Campo rotulo="Saída" id={id("saida")} erro={erros.saida}>
        <Input
          id={id("saida")}
          name={nome("saida")}
          type="time"
          value={jornada.saida}
          onChange={(evento) => aoMudar("saida", evento.target.value)}
          aria-invalid={Boolean(erros.saida)}
        />
      </Campo>
      <Campo rotulo="Intervalo" id={id("intrajornada")} erro={erros.intrajornada}>
        <Input
          id={id("intrajornada")}
          name={nome("intrajornadaMinutos")}
          value={jornada.intrajornada}
          onChange={(evento) => aoMudar("intrajornada", evento.target.value)}
          placeholder="0:00"
          inputMode="numeric"
          className="tabular-nums"
          aria-invalid={Boolean(erros.intrajornada)}
        />
      </Campo>
      <Campo rotulo="Extras previstas" id={id("extras")} erro={erros.extras}>
        <Input
          id={id("extras")}
          name={nome("horasExtrasMinutos")}
          value={jornada.extras}
          onChange={(evento) => aoMudar("extras", evento.target.value)}
          placeholder="0:00"
          inputMode="numeric"
          className="tabular-nums"
          aria-invalid={Boolean(erros.extras)}
        />
      </Campo>
      <Campo rotulo="Marcações" id={id("marcacoes")} erro={erros.marcacoes}>
        <Input
          id={id("marcacoes")}
          name={nome("marcacoesEsperadas")}
          type="number"
          min={2}
          max={8}
          step={2}
          value={jornada.marcacoes}
          onChange={(evento) => aoMudar("marcacoes", evento.target.value)}
          className="tabular-nums"
          aria-invalid={Boolean(erros.marcacoes)}
        />
      </Campo>
    </div>
  );
}

/** O "⋯" da barra: desativar (com confirmacao) ou reativar. */
function MenuDaEscala({ escala }: { escala: EscalaResumo }) {
  const [confirmando, setConfirmando] = useState(false);
  const [estado, formAction, pendente] = useActionState(
    definirSituacaoEscala,
    estadoInicialSituacao,
  );
  const formulario = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    } else if (estado.status === "error") {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  const [estadoVisto, setEstadoVisto] = useState(estado);

  if (estado !== estadoVisto) {
    setEstadoVisto(estado);
    setConfirmando(false);
  }

  return (
    <>
      <form ref={formulario} action={formAction} hidden>
        <input type="hidden" name="escalaId" value={escala.id} />
        <input type="hidden" name="ativa" value={escala.ativa ? "false" : "true"} />
      </form>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Mais ações">
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {escala.ativa ? (
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirmando(true)}>
              Desativar escala
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => formulario.current?.requestSubmit()}>
              Reativar escala
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Confirmacao
        aberta={confirmando}
        aoMudar={setConfirmando}
        pergunta="Desativar esta escala?"
        consequencia={
          escala.emUso > 0
            ? `${escala.emUso} ${escala.emUso === 1 ? "funcionário usa" : "funcionários usam"} esta escala e ${escala.emUso === 1 ? "continua" : "continuam"} com ela; ela só deixa de ser oferecida em atribuição nova.`
            : "Ela deixa de ser oferecida em atribuição nova. Dá para reativar depois."
        }
        verbo="Desativar escala"
        pendente={pendente}
        aoConfirmar={() => formulario.current?.requestSubmit()}
      />
    </>
  );
}
