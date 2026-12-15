"use client";

import { LoaderCircle } from "lucide-react";
import { startTransition, useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { Confirmacao } from "@/components/confirmacao";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { EventoCor, EventoNatureza } from "@/db/schema";
import { atualizarEvento, criarEvento } from "@/features/eventos/actions";
import {
  CORES_EVENTO,
  NATUREZAS_EVENTO,
  normalizarCodigo,
  rotuloDaNatureza,
} from "@/features/eventos/cores";
import type { EventoResumo, ListaDeEventos } from "@/features/eventos/types";
import { cn } from "@/lib/utils";

const ID_DO_FORMULARIO = "formulario-evento";

/** As quatro caixas do que o dia pede, na ordem da lista. */
const EXIGENCIAS = [
  { campo: "exigeHorario", rotulo: "Horário", ajuda: "entrada e saída do dia" },
  { campo: "exigePessoa", rotulo: "Pessoa", ajuda: "quem cobriu, com quem trocou" },
  { campo: "exigeDestino", rotulo: "Posto", ajuda: "para onde a pessoa foi" },
  { campo: "exigeDiaTrabalhado", rotulo: "Dia trabalhado", ajuda: "a data da folga trabalhada" },
] as const;

type Exigencia = (typeof EXIGENCIAS)[number]["campo"];

/** Os padroes que o previsto da grade escreve; os das outras naturezas nao sao lidos. */
const NATUREZAS_DO_PREVISTO: readonly EventoNatureza[] = ["trabalho", "folga"];

/** O que as duas actions devolvem, no recorte que o painel le. */
type EstadoDoEnvio = {
  status: "idle" | "success" | "error";
  mensagem?: string;
  erros?: Partial<Record<string, string[]>>;
};

/**
 * O cadastro e a edicao de um evento, sobre a lista.
 *
 * Todo campo e controlado e o envio monta o `FormData` a mao: com `<form
 * action>`, o React resetaria o formulario depois da action, e o checkbox do
 * Radix repassa o reset ao `onCheckedChange` — a recusa desmarcaria sozinha o
 * que a pessoa tinha acabado de marcar.
 *
 * `criarEvento()` e `atualizarEvento()` nao sabem que o formulario mudou: os
 * nomes dos campos sao os mesmos, e o "Ativo" virou o Desativar do rodape.
 */
export function PainelDoEvento({
  aberto,
  aoMudar,
  evento,
  naturezaInicial,
  padroes,
}: {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  /** `null` no cadastro novo. */
  evento: EventoResumo | null;
  /** A natureza do evento novo: o aviso de padrao faltando abre ja nela. */
  naturezaInicial?: EventoNatureza;
  padroes: ListaDeEventos["padroes"];
}) {
  const [estado, enviar, pendente] = useActionState<EstadoDoEnvio, FormData>(
    // O estado anterior nao e lido por nenhuma das duas.
    (_anterior, dados) =>
      evento ? atualizarEvento({ status: "idle" }, dados) : criarEvento({ status: "idle" }, dados),
    { status: "idle" },
  );

  const [codigo, setCodigo] = useState(evento?.codigo ?? "");
  const [rotulo, setRotulo] = useState(evento?.rotulo ?? "");
  const [descricao, setDescricao] = useState(evento?.descricao ?? "");
  const [natureza, setNatureza] = useState<EventoNatureza>(
    evento?.natureza ?? naturezaInicial ?? "trabalho",
  );
  const [cor, setCor] = useState<EventoCor>(evento?.cor ?? "azul");
  const [exigencias, setExigencias] = useState<Record<Exigencia, boolean>>({
    exigeHorario: evento?.exigeHorario ?? false,
    exigePessoa: evento?.exigePessoa ?? false,
    exigeDestino: evento?.exigeDestino ?? false,
    exigeDiaTrabalhado: evento?.exigeDiaTrabalhado ?? false,
  });
  const [padrao, setPadrao] = useState(
    evento ? evento.padrao : naturezaInicial ? !padroes[naturezaInicial] : false,
  );
  const [confirmando, setConfirmando] = useState(false);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
      aoMudar(false);
    } else if (estado.status === "error" && !estado.erros) {
      toast.error(estado.mensagem);
    }
    // So a resposta da action decide; `aoMudar` muda a cada render da lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  function montarEnvio(ativo: boolean) {
    const dados = new FormData();

    dados.set("codigo", codigo);
    dados.set("rotulo", rotulo);
    dados.set("descricao", descricao);
    dados.set("natureza", natureza);
    dados.set("cor", cor);

    // A action le checkbox como o navegador o manda: presente e marcado.
    for (const { campo } of EXIGENCIAS) {
      if (exigencias[campo]) {
        dados.set(campo, "on");
      }
    }

    if (padrao) {
      dados.set("padrao", "on");
    }

    if (evento) {
      dados.set("eventoId", evento.id);

      if (ativo) {
        dados.set("ativo", "on");
      }
    }

    startTransition(() => enviar(dados));
  }

  /** Trocar a natureza desmarca o padrao: ser padrao de Folga nao diz nada sobre Falta. */
  function escolherNatureza(nova: EventoNatureza) {
    setNatureza(nova);
    setPadrao(Boolean(evento?.padrao && evento.natureza === nova));
  }

  const erro = (campo: string) => estado.erros?.[campo]?.[0];
  const sigla = normalizarCodigo(codigo) || "?";
  const efeito = NATUREZAS_EVENTO.find((item) => item.id === natureza)?.efeito;
  const ehPadraoAgora = Boolean(evento?.padrao && evento.ativo && evento.natureza === natureza);

  return (
    <Sheet open={aberto} onOpenChange={(proximo) => (pendente ? null : aoMudar(proximo))}>
      <SheetContent className="w-[420px] gap-0 sm:max-w-[420px]">
        <SheetHeader className="border-b">
          <SheetTitle>{evento ? `${evento.codigo} · ${evento.rotulo}` : "Novo evento"}</SheetTitle>
          <SheetDescription>
            {evento
              ? evento.ativo
                ? rotuloDaNatureza(evento.natureza)
                : "Evento inativo: a grade não o oferece."
              : "A sigla que a grade passa a aceitar."}
          </SheetDescription>
        </SheetHeader>

        <form
          id={ID_DO_FORMULARIO}
          onSubmit={(envio) => {
            envio.preventDefault();
            montarEnvio(evento ? evento.ativo : true);
          }}
          onKeyDown={(tecla) => {
            if (tecla.key === "Enter" && (tecla.ctrlKey || tecla.metaKey)) {
              tecla.preventDefault();
              tecla.currentTarget.requestSubmit();
            }
          }}
          className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4"
        >
          <div className="grid grid-cols-[96px_1fr] gap-3">
            {/* Os erros de sigla e nome vao embaixo dos dois: a coluna da sigla nao cabe a frase. */}
            <Campo rotulo="Sigla" id="evento-codigo">
              <Input
                id="evento-codigo"
                value={codigo}
                onChange={(campo) => setCodigo(campo.target.value)}
                placeholder="D"
                maxLength={6}
                className="font-mono uppercase"
                aria-invalid={Boolean(erro("codigo"))}
                autoFocus={!evento}
              />
            </Campo>
            <Campo rotulo="Nome" id="evento-rotulo">
              <Input
                id="evento-rotulo"
                value={rotulo}
                onChange={(campo) => setRotulo(campo.target.value)}
                placeholder="Diurno"
                aria-invalid={Boolean(erro("rotulo"))}
              />
            </Campo>
            {erro("codigo") || erro("rotulo") ? (
              <p className="text-destructive col-span-2 -mt-1 text-xs">
                {[erro("codigo"), erro("rotulo")].filter(Boolean).join(". ")}.
              </p>
            ) : null}
            <Campo
              rotulo="Descrição"
              id="evento-descricao"
              erro={erro("descricao")}
              className="col-span-2"
            >
              <Textarea
                id="evento-descricao"
                value={descricao}
                onChange={(campo) => setDescricao(campo.target.value)}
                rows={2}
                placeholder="Opcional: o que a sigla quer dizer na operação"
                aria-invalid={Boolean(erro("descricao"))}
              />
            </Campo>
          </div>

          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">Natureza</legend>
            <div role="radiogroup" aria-label="Natureza" className="grid grid-cols-3 gap-1.5">
              {NATUREZAS_EVENTO.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={natureza === item.id}
                  onClick={() => escolherNatureza(item.id)}
                  className={cn(
                    "h-7 rounded-md border text-sm transition-colors",
                    natureza === item.id
                      ? "border-primary bg-primary/10 text-foreground font-medium"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {item.rotulo}
                </button>
              ))}
            </div>
            <p className="text-muted-foreground text-xs">
              {rotuloDaNatureza(natureza)}: {efeito}.
            </p>
            {erro("natureza") ? (
              <p className="text-destructive text-xs">{erro("natureza")}</p>
            ) : null}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">Cor na grade</legend>
            <div className="flex gap-2">
              {CORES_EVENTO.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.rotulo}
                  aria-pressed={cor === item.id}
                  title={item.rotulo}
                  onClick={() => setCor(item.id)}
                  className={cn(
                    "ring-offset-background flex h-8 min-w-10 items-center justify-center rounded-sm px-1.5 font-mono text-xs font-medium",
                    item.classes,
                    cor === item.id ? "ring-primary ring-2 ring-offset-2" : "opacity-80",
                  )}
                >
                  {sigla}
                </button>
              ))}
            </div>
            {erro("cor") ? <p className="text-destructive text-xs">{erro("cor")}</p> : null}
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-2 font-medium">O que o dia pede</legend>
            {EXIGENCIAS.map((item) => (
              <div key={item.campo} className="flex items-center gap-2">
                <Checkbox
                  id={`evento-${item.campo}`}
                  checked={exigencias[item.campo]}
                  onCheckedChange={(marcado) =>
                    setExigencias((atuais) => ({ ...atuais, [item.campo]: marcado === true }))
                  }
                />
                <Label htmlFor={`evento-${item.campo}`} className="font-normal">
                  {item.rotulo}
                  <span className="text-muted-foreground">· {item.ajuda}</span>
                </Label>
              </div>
            ))}
          </fieldset>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Checkbox
                id="evento-padrao"
                checked={padrao}
                onCheckedChange={(marcado) => setPadrao(marcado === true)}
              />
              <Label htmlFor="evento-padrao">Padrão de {rotuloDaNatureza(natureza)}</Label>
            </div>
            <FraseDoPadrao
              natureza={natureza}
              marcado={padrao}
              atual={padroes[natureza]}
              eventoId={evento?.id}
              ehPadraoAgora={ehPadraoAgora}
            />
          </div>
        </form>

        <SheetFooter className="flex-row items-center border-t">
          {evento ? (
            evento.ativo ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                disabled={pendente}
                onClick={() => setConfirmando(true)}
              >
                Desativar
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                disabled={pendente}
                onClick={() => montarEnvio(true)}
              >
                Reativar
              </Button>
            )
          ) : null}
          <Button
            type="button"
            variant="ghost"
            className="ml-auto"
            onClick={() => aoMudar(false)}
            disabled={pendente}
          >
            Cancelar
          </Button>
          <Button type="submit" form={ID_DO_FORMULARIO} disabled={pendente}>
            {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
            Salvar
          </Button>
        </SheetFooter>

        {evento ? (
          <Confirmacao
            aberta={confirmando}
            aoMudar={setConfirmando}
            pergunta={`Desativar ${evento.codigo} (${evento.rotulo})?`}
            consequencia={
              ehPadraoAgora && NATUREZAS_DO_PREVISTO.includes(evento.natureza)
                ? `A grade deixa de oferecer a sigla. Ela é o padrão de ${rotuloDaNatureza(evento.natureza)}: sem ela, o previsto nasce em branco até outro evento ser o padrão.`
                : "A grade deixa de oferecer a sigla. Os dias já preenchidos com ela continuam como estão, e reativar a traz de volta."
            }
            verbo="Desativar"
            perigo
            pendente={pendente}
            aoConfirmar={() => {
              setConfirmando(false);
              montarEnvio(false);
            }}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/**
 * O que marcar (ou desmarcar) o padrao faz: so pode haver um por natureza, e
 * marcar este desmarca o anterior na mesma gravacao — o aviso diz qual.
 */
function FraseDoPadrao({
  natureza,
  marcado,
  atual,
  eventoId,
  ehPadraoAgora,
}: {
  natureza: EventoNatureza;
  marcado: boolean;
  atual: ListaDeEventos["padroes"][EventoNatureza];
  eventoId?: string;
  ehPadraoAgora: boolean;
}) {
  const doPrevisto = NATUREZAS_DO_PREVISTO.includes(natureza);
  const nome = rotuloDaNatureza(natureza);
  const outro = atual && atual.id !== eventoId ? atual : null;

  if (marcado) {
    if (outro) {
      return (
        <p className="text-aviso text-xs">
          Hoje o padrão é {outro.codigo} ({outro.rotulo}): passa a ser este.
        </p>
      );
    }

    return (
      <p className="text-muted-foreground text-xs">
        {doPrevisto
          ? `É a sigla que o previsto da grade escreve nos dias de ${nome.toLowerCase()}.`
          : "Só os padrões de Trabalho e de Folga entram no previsto da grade."}
      </p>
    );
  }

  if (outro) {
    return (
      <p className="text-muted-foreground text-xs">
        O padrão hoje é {outro.codigo} ({outro.rotulo}).
      </p>
    );
  }

  if (doPrevisto) {
    return (
      <p className="text-aviso text-xs">
        {ehPadraoAgora ? "Desmarcado, fica sem" : "Não há"} padrão de {nome}: o previsto da grade
        nasce em branco.
      </p>
    );
  }

  return null;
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
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {erro ? <p className="text-destructive text-xs">{erro}</p> : null}
    </div>
  );
}
