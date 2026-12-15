"use client";

import { Copy, LoaderCircle } from "lucide-react";
import { startTransition, useActionState, useEffect, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { salvarGrupo } from "@/features/efetivos/coleta/actions";
import {
  NOME_MAXIMO_DO_GRUPO,
  OBSERVACOES_MAXIMAS,
  estadoInicialGrupo,
  type CamposDoGrupo,
} from "@/features/efetivos/coleta/types";
import type { PostoParaEscolha } from "@/features/postos/types";

const ID_DO_FORMULARIO = "formulario-grupo";

/** O que o painel abre preenchido: um grupo cadastrado, um detectado ou nada. */
export type GrupoDoPainel = {
  id: string | null;
  grupoId: string;
  nome: string;
  postoId: string | null;
  ativo: boolean;
  observacoesExtracao: string | null;
  /** So no "Cadastrar pelo ID...": de resto o id vem da Z-API e nao se digita. */
  idEditavel?: boolean;
};

/**
 * Cadastro e edicao de um grupo, no painel lateral.
 *
 * O conteudo so existe com o painel aberto (o Radix desmonta o `Content` ao
 * fechar), entao cada abertura comeca dos valores do grupo escolhido — e o
 * `useActionState` de dentro comeca do zero junto.
 */
export function PainelDoGrupo({
  grupo,
  postos,
  aoFechar,
}: {
  /** `null` fecha o painel. */
  grupo: GrupoDoPainel | null;
  postos: readonly PostoParaEscolha[];
  aoFechar: () => void;
}) {
  return (
    <Sheet open={grupo !== null} onOpenChange={(aberto) => (aberto ? null : aoFechar())}>
      <SheetContent className="w-[420px] gap-0 sm:max-w-[420px]">
        <SheetHeader className="border-b">
          <SheetTitle>{grupo?.id ? grupo.nome : "Cadastrar grupo"}</SheetTitle>
          <SheetDescription>
            {grupo?.id
              ? "As mensagens já coletadas continuam ligadas a este grupo."
              : "As mensagens deste grupo passam a ser guardadas a partir de agora."}
          </SheetDescription>
        </SheetHeader>

        {grupo ? <Formulario grupo={grupo} postos={postos} aoConcluir={aoFechar} /> : null}
      </SheetContent>
    </Sheet>
  );
}

function Formulario({
  grupo,
  postos,
  aoConcluir,
}: {
  grupo: GrupoDoPainel;
  postos: readonly PostoParaEscolha[];
  aoConcluir: () => void;
}) {
  const [estado, formAction, pendente] = useActionState(salvarGrupo, estadoInicialGrupo);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
      aoConcluir();
    }

    if (estado.status === "error" && !estado.erros) {
      toast.error(estado.mensagem);
    }
    // `aoConcluir` fica de fora: so a resposta nova deve disparar o aviso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  const erro = (campo: CamposDoGrupo) => estado.erros?.[campo]?.[0];

  // O envio chama a action pela mao, e nao por `<form action>`: o React reseta
  // o formulario depois de toda action, e a recusa apagaria o que acabou de ser
  // digitado — os campos voltariam aos valores com que o painel abriu.
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    startTransition(() => formAction(dados));
  }

  return (
    <>
      <form
        id={ID_DO_FORMULARIO}
        onSubmit={enviar}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4"
      >
        <input type="hidden" name="id" value={grupo.id ?? ""} />

        <Campo rotulo="Nome" id="grupo-nome" erro={erro("nome")}>
          <Input
            id="grupo-nome"
            name="nome"
            defaultValue={grupo.nome}
            maxLength={NOME_MAXIMO_DO_GRUPO}
            aria-invalid={Boolean(erro("nome"))}
            autoComplete="off"
            required
            autoFocus
          />
        </Campo>

        <Campo rotulo="ID do grupo na Z-API" id="grupo-id" erro={erro("grupoId")}>
          <div className="flex gap-2">
            <Input
              id="grupo-id"
              name="grupoId"
              defaultValue={grupo.grupoId}
              readOnly={!grupo.idEditavel}
              placeholder="120363019502650977-group"
              aria-invalid={Boolean(erro("grupoId"))}
              className="read-only:bg-muted/40 font-mono"
              autoComplete="off"
              required
            />
            {grupo.idEditavel ? null : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  navigator.clipboard
                    .writeText(grupo.grupoId)
                    .then(() => toast.success("ID copiado."))
                }
              >
                <Copy aria-hidden />
                Copiar
              </Button>
            )}
          </div>
        </Campo>

        <Campo rotulo="Posto padrão" id="grupo-posto" erro={erro("postoId")}>
          <NativeSelect
            id="grupo-posto"
            name="postoId"
            defaultValue={grupo.postoId ?? ""}
            aria-invalid={Boolean(erro("postoId"))}
          >
            <option value="">Sem posto padrão</option>
            {postos.map((posto) => (
              <option key={posto.id} value={posto.id}>
                {posto.codigo} — {posto.nome}
              </option>
            ))}
          </NativeSelect>
        </Campo>

        <Campo
          rotulo="Observações para a extração"
          id="grupo-observacoes"
          erro={erro("observacoesExtracao")}
        >
          <Textarea
            id="grupo-observacoes"
            name="observacoesExtracao"
            defaultValue={grupo.observacoesExtracao ?? ""}
            maxLength={OBSERVACOES_MAXIMAS}
            rows={5}
            placeholder="O líder manda o diurno e o noturno numa mensagem só."
            aria-invalid={Boolean(erro("observacoesExtracao"))}
          />
        </Campo>

        <div className="flex items-center gap-2">
          <Checkbox id="grupo-ativo" name="ativo" defaultChecked={grupo.ativo} />
          <Label htmlFor="grupo-ativo">Coletar as mensagens deste grupo</Label>
        </div>
      </form>

      <SheetFooter className="flex-row justify-end border-t">
        <Button type="button" variant="ghost" onClick={aoConcluir} disabled={pendente}>
          Cancelar
        </Button>
        <Button type="submit" form={ID_DO_FORMULARIO} disabled={pendente}>
          {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
          {grupo.id ? "Salvar" : "Cadastrar"}
        </Button>
      </SheetFooter>
    </>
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
    <div className="space-y-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {erro ? <p className="text-destructive text-xs">{erro}</p> : null}
    </div>
  );
}
