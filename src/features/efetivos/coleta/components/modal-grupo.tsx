"use client";

import { LoaderCircle, Save } from "lucide-react";
import { startTransition, useActionState, useEffect, useId, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { salvarGrupo } from "@/features/efetivos/coleta/actions";
import {
  NOME_MAXIMO_DO_GRUPO,
  OBSERVACOES_MAXIMAS,
  estadoInicialGrupo,
  type CamposDoGrupo,
} from "@/features/efetivos/coleta/types";
import type { PostoParaEscolha } from "@/features/postos/types";

/** O que o modal abre preenchido: um grupo cadastrado, um detectado ou nada. */
export type GrupoDoModal = {
  id: string | null;
  grupoId: string;
  nome: string;
  postoId: string | null;
  ativo: boolean;
  observacoesExtracao: string | null;
};

/**
 * Cadastro e edicao de um grupo monitorado.
 *
 * O conteudo so existe com o modal aberto (o Radix desmonta o `Content` ao
 * fechar), entao cada abertura comeca dos valores do grupo escolhido — e o
 * `useActionState` de dentro comeca do zero junto.
 */
export function ModalGrupo({
  grupo,
  postos,
  aoFechar,
}: {
  /** `null` fecha o modal. */
  grupo: GrupoDoModal | null;
  postos: readonly PostoParaEscolha[];
  aoFechar: () => void;
}) {
  return (
    <Dialog open={grupo !== null} onOpenChange={(aberto) => (aberto ? null : aoFechar())}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{grupo?.id ? "Editar grupo" : "Cadastrar grupo"}</DialogTitle>
          <DialogDescription>
            {grupo?.id
              ? "As mensagens ja coletadas continuam ligadas a este grupo."
              : "As mensagens deste grupo passam a ser guardadas a partir de agora."}
          </DialogDescription>
        </DialogHeader>

        {grupo ? <Formulario grupo={grupo} postos={postos} aoConcluir={aoFechar} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({
  grupo,
  postos,
  aoConcluir,
}: {
  grupo: GrupoDoModal;
  postos: readonly PostoParaEscolha[];
  aoConcluir: () => void;
}) {
  const prefixo = useId();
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
  const id = (campo: string) => `${prefixo}-${campo}`;

  // O envio chama a action pela mao, e nao por `<form action>`: o React reseta
  // o formulario depois de toda action, e a recusa apagaria o que acabou de ser
  // digitado — os campos voltariam aos valores com que o modal abriu.
  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    startTransition(() => formAction(dados));
  }

  return (
    <form onSubmit={enviar} className="space-y-4">
      <input type="hidden" name="id" value={grupo.id ?? ""} />

      <div className="space-y-1.5">
        <Label htmlFor={id("nome")}>Nome</Label>
        <Input
          id={id("nome")}
          name="nome"
          defaultValue={grupo.nome}
          maxLength={NOME_MAXIMO_DO_GRUPO}
          aria-invalid={Boolean(erro("nome"))}
          autoComplete="off"
          required
          autoFocus
        />
        {erro("nome") ? <p className="text-destructive text-sm">{erro("nome")}</p> : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={id("grupoId")}>ID do grupo na Z-API</Label>
        <Input
          id={id("grupoId")}
          name="grupoId"
          defaultValue={grupo.grupoId}
          placeholder="120363019502650977-group"
          aria-invalid={Boolean(erro("grupoId"))}
          className="font-mono"
          autoComplete="off"
          required
        />
        {erro("grupoId") ? <p className="text-destructive text-sm">{erro("grupoId")}</p> : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={id("postoId")}>Posto padrao</Label>
        <NativeSelect
          id={id("postoId")}
          name="postoId"
          defaultValue={grupo.postoId ?? ""}
          aria-invalid={Boolean(erro("postoId"))}
        >
          <option value="">Sem posto padrao</option>
          {postos.map((posto) => (
            <option key={posto.id} value={posto.id}>
              {posto.codigo} — {posto.nome}
            </option>
          ))}
        </NativeSelect>
        {erro("postoId") ? <p className="text-destructive text-sm">{erro("postoId")}</p> : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={id("observacoes")}>Observacoes para a extracao</Label>
        <Textarea
          id={id("observacoes")}
          name="observacoesExtracao"
          defaultValue={grupo.observacoesExtracao ?? ""}
          maxLength={OBSERVACOES_MAXIMAS}
          rows={4}
          placeholder="Ex.: o lider manda o diurno e o noturno numa mensagem so."
          aria-invalid={Boolean(erro("observacoesExtracao"))}
        />
        {erro("observacoesExtracao") ? (
          <p className="text-destructive text-sm">{erro("observacoesExtracao")}</p>
        ) : null}
      </div>

      <div className="flex items-center gap-3">
        <Checkbox id={id("ativo")} name="ativo" defaultChecked={grupo.ativo} />
        <Label htmlFor={id("ativo")}>Coletar as mensagens deste grupo</Label>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={aoConcluir}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pendente}>
          {pendente ? <LoaderCircle className="animate-spin" /> : <Save aria-hidden />}
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}
