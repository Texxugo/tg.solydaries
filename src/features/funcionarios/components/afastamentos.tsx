"use client";

import { CalendarPlus, LoaderCircle, Trash2 } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ChipSituacao } from "@/components/chip-situacao";
import { Confirmacao } from "@/components/confirmacao";
import { Tecla } from "@/components/tecla";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarData } from "@/features/competencias/periodo";
import { registrarAfastamento, removerAfastamento } from "@/features/funcionarios/actions";
import {
  diasDeAfastamento,
  rotuloDoAfastamento,
  TIPOS_DE_AFASTAMENTO,
} from "@/features/funcionarios/afastamentos";
import {
  estadoInicialRegistrarAfastamento,
  estadoInicialRemoverAfastamento,
  type AfastamentoResumo,
} from "@/features/funcionarios/types";

/**
 * Os periodos em que a pessoa nao devia bater ponto: ferias, atestado, INSS.
 * Uma tabela na ficha, com o atual marcado "Em curso"; registrar abre o painel
 * lateral. Editar nao existe — corrige-se removendo e lancando de novo.
 */
export function Afastamentos({
  funcionarioId,
  nome,
  afastamentos,
  hoje,
}: {
  funcionarioId: string;
  nome: string;
  afastamentos: readonly AfastamentoResumo[];
  /** `YYYY-MM-DD` no fuso do portal. */
  hoje: string;
}) {
  const [registrando, setRegistrando] = useState(false);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">
          Afastamentos
          {afastamentos.length > 0 ? (
            <span className="text-muted-foreground ml-1.5 font-normal tabular-nums">
              {afastamentos.length}
            </span>
          ) : null}
        </h2>
        <Button variant="outline" size="sm" onClick={() => setRegistrando(true)}>
          <CalendarPlus aria-hidden />
          Registrar afastamento
        </Button>
      </div>

      {afastamentos.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nenhum afastamento registrado.</p>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tipo</TableHead>
                <TableHead>Período</TableHead>
                <TableHead className="text-right">Dias</TableHead>
                <TableHead>Observação</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {afastamentos.map((afastamento) => {
                const emCurso = hoje >= afastamento.dataInicio && hoje <= afastamento.dataFim;

                return (
                  <TableRow key={afastamento.id}>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <span className="font-medium">{rotuloDoAfastamento(afastamento.tipo)}</span>
                        {emCurso ? <ChipSituacao tom="aviso">Em curso</ChipSituacao> : null}
                      </span>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatarData(afastamento.dataInicio)} a {formatarData(afastamento.dataFim)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {diasDeAfastamento(afastamento)}
                    </TableCell>
                    <TableCell className="text-muted-foreground max-w-48 truncate">
                      {afastamento.observacao ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Remover afastamento={afastamento} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <PainelDoAfastamento
        aberto={registrando}
        aoMudar={setRegistrando}
        funcionarioId={funcionarioId}
        nome={nome}
      />
    </section>
  );
}

/** O painel lateral de registrar: tipo, inicio, fim e observacao. */
function PainelDoAfastamento({
  aberto,
  aoMudar,
  funcionarioId,
  nome,
}: {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  funcionarioId: string;
  nome: string;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, formAction, pendente] = useActionState(
    registrarAfastamento,
    estadoInicialRegistrarAfastamento,
  );

  // Sucesso fecha o painel — estado do pai, entao no efeito, e nao no render.
  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
      aoMudar(false);
    } else if (estado.status === "error" && !estado.erros) {
      toast.error(estado.mensagem);
    }
  }, [estado, aoMudar]);

  const erro = (campo: keyof NonNullable<typeof estado.erros>) => estado.erros?.[campo]?.[0];

  return (
    <Sheet open={aberto} onOpenChange={(proximo) => (pendente ? null : aoMudar(proximo))}>
      <SheetContent className="w-[400px] gap-0 sm:max-w-[400px]">
        <SheetHeader className="border-b">
          <SheetTitle>Registrar afastamento</SheetTitle>
          <SheetDescription>{nome}</SheetDescription>
        </SheetHeader>

        <form
          ref={formulario}
          action={formAction}
          onKeyDown={(evento) => {
            if (evento.key === "Enter" && (evento.ctrlKey || evento.metaKey)) {
              evento.preventDefault();
              formulario.current?.requestSubmit();
            }
          }}
          className="flex flex-1 flex-col gap-4 p-4"
        >
          <input type="hidden" name="funcionarioId" value={funcionarioId} />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tipo">Tipo</Label>
            <NativeSelect id="tipo" name="tipo" defaultValue="ferias">
              {TIPOS_DE_AFASTAMENTO.map((atual) => (
                <option key={atual.tipo} value={atual.tipo}>
                  {atual.rotulo}
                </option>
              ))}
            </NativeSelect>
            {erro("tipo") ? <p className="text-destructive text-xs">{erro("tipo")}</p> : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dataInicio">Início</Label>
              <Input
                id="dataInicio"
                name="dataInicio"
                type="date"
                required
                aria-invalid={Boolean(erro("dataInicio"))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dataFim">Fim</Label>
              <Input
                id="dataFim"
                name="dataFim"
                type="date"
                required
                aria-invalid={Boolean(erro("dataFim"))}
              />
            </div>
            {erro("dataInicio") || erro("dataFim") ? (
              <p className="text-destructive col-span-2 text-xs">
                {erro("dataInicio") ?? erro("dataFim")}
              </p>
            ) : (
              <p className="text-muted-foreground col-span-2 text-xs">
                As duas datas entram. Um dia só: a mesma data nas duas.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="observacao">Observação</Label>
            <Input
              id="observacao"
              name="observacao"
              placeholder="Número do atestado, benefício do INSS…"
              aria-invalid={Boolean(erro("observacao"))}
            />
            {erro("observacao") ? (
              <p className="text-destructive text-xs">{erro("observacao")}</p>
            ) : null}
          </div>
        </form>

        <SheetFooter className="flex-row justify-end border-t">
          <Button variant="ghost" onClick={() => aoMudar(false)} disabled={pendente}>
            Cancelar
          </Button>
          <Button onClick={() => formulario.current?.requestSubmit()} disabled={pendente}>
            {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
            Registrar
            <Tecla className="border-white/30 bg-white/15 text-white">Ctrl Enter</Tecla>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/** Remover pede confirmacao: enquanto a linha existir, ela tira dias da apuracao. */
function Remover({ afastamento }: { afastamento: AfastamentoResumo }) {
  const [confirmando, setConfirmando] = useState(false);
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, formAction, pendente] = useActionState(
    removerAfastamento,
    estadoInicialRemoverAfastamento,
  );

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

  const periodo = `${formatarData(afastamento.dataInicio)} a ${formatarData(afastamento.dataFim)}`;

  return (
    <>
      <form ref={formulario} action={formAction} hidden>
        <input type="hidden" name="afastamentoId" value={afastamento.id} />
      </form>
      <Button
        variant="ghost"
        size="icon-sm"
        className="text-icone hover:text-destructive"
        onClick={() => setConfirmando(true)}
        aria-label={`Remover o afastamento de ${periodo}`}
      >
        <Trash2 aria-hidden />
      </Button>
      <Confirmacao
        aberta={confirmando}
        aoMudar={setConfirmando}
        pergunta="Remover este afastamento?"
        consequencia={`${rotuloDoAfastamento(afastamento.tipo)} de ${periodo}: os dias voltam a ser apurados no ponto.`}
        verbo="Remover afastamento"
        pendente={pendente}
        aoConfirmar={() => formulario.current?.requestSubmit()}
      />
    </>
  );
}
