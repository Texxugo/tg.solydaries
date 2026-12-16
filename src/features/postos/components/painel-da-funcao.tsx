"use client";

import { LoaderCircle } from "lucide-react";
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
import type { EscalaParaAtribuicao } from "@/features/escalas/types";
import type { EventoDaGrade } from "@/features/eventos/types";
import { atualizarFuncao, criarFuncao } from "@/features/postos/actions";
import {
  estadoInicialFuncao,
  type FuncaoResumo,
  type PeriodoDaPrevia,
} from "@/features/postos/types";

import { VigenciasDaTurma } from "./vigencias-da-funcao";

const ID_DO_FORMULARIO = "formulario-funcao";

/**
 * O painel lateral de uma funcao: nome, sigla e observacao num formulario
 * (`criarFuncao`/`atualizarFuncao`), e embaixo as vigencias de escala e de
 * contraescala, cada uma com o proprio envio (`salvarVigencia`). Sao formularios
 * irmaos, e nao aninhados: os botoes do rodape alcancam o da funcao pelo
 * atributo `form`.
 *
 * Funcao nova so tem os dados: a escala se define depois de existir, e o painel
 * segue nela assim que a action devolve o id (`aoCriar`).
 */
export function PainelDaFuncao({
  aberto,
  aoMudar,
  postoId,
  rotuloDoPosto,
  funcao,
  eventosDeTrabalho,
  escalas,
  periodo,
  aoCriar,
  recemCriada,
}: {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  postoId: string;
  rotuloDoPosto: string;
  /** `null` na funcao nova. */
  funcao: FuncaoResumo | null;
  eventosDeTrabalho: readonly EventoDaGrade[];
  escalas: readonly EscalaParaAtribuicao[];
  periodo: PeriodoDaPrevia;
  aoCriar: (funcaoId: string) => void;
  /** A funcao acabou de nascer: a escala abre direto no formulario. */
  recemCriada: boolean;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, formAction, pendente] = useActionState(
    funcao ? atualizarFuncao : criarFuncao,
    estadoInicialFuncao,
  );
  const [confirmando, setConfirmando] = useState(false);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);

      if (!funcao && estado.funcaoId) {
        aoCriar(estado.funcaoId);
      } else {
        aoMudar(false);
      }
    } else if (estado.status === "error" && !estado.erros) {
      toast.error(estado.mensagem);
    }
    // So a resposta da action decide; `funcao` e os callbacks mudam a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  /** Desativar e reativar sao o mesmo envio, com `ativa` trocado. */
  function enviarSituacao(ativa: boolean) {
    if (!formulario.current) {
      return;
    }

    const dados = new FormData(formulario.current);
    dados.delete("ativa");

    if (ativa) {
      dados.set("ativa", "on");
    }

    startTransition(() => formAction(dados));
  }

  const erro = (campo: keyof NonNullable<typeof estado.erros>) => estado.erros?.[campo]?.[0];
  const sigla = funcao?.eventoTrabalhoCodigo;

  return (
    <Sheet open={aberto} onOpenChange={(proximo) => (pendente ? null : aoMudar(proximo))}>
      <SheetContent className="w-[480px] gap-0 sm:max-w-[480px]">
        <SheetHeader className="border-b">
          <SheetTitle>{funcao ? funcao.nome : "Nova função"}</SheetTitle>
          <SheetDescription>
            {rotuloDoPosto}
            {funcao && !funcao.ativa ? " · função inativa" : ""}
          </SheetDescription>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">
          <form
            id={ID_DO_FORMULARIO}
            ref={formulario}
            // Remonta com os dados novos depois do `refresh()`, e limpo na recusa nao.
            key={funcao ? [funcao.nome, funcao.eventoTrabalhoId, funcao.observacao].join("|") : ""}
            action={formAction}
            onKeyDown={(evento) => {
              if (evento.key === "Enter" && (evento.ctrlKey || evento.metaKey)) {
                evento.preventDefault();
                formulario.current?.requestSubmit();
              }
            }}
            className="grid grid-cols-[1fr_160px] gap-3"
          >
            {funcao ? (
              <>
                <input type="hidden" name="funcaoId" value={funcao.id} />
                {funcao.ativa ? <input type="hidden" name="ativa" value="on" /> : null}
              </>
            ) : (
              <input type="hidden" name="postoId" value={postoId} />
            )}

            <Campo rotulo="Nome" id="funcao-nome" erro={erro("nome")}>
              <Input
                id="funcao-nome"
                name="nome"
                defaultValue={estado.valores?.nome ?? funcao?.nome}
                placeholder="Portaria noturna"
                aria-invalid={Boolean(erro("nome"))}
                autoFocus={!funcao}
              />
            </Campo>

            <Campo rotulo="Sigla" id="funcao-sigla" erro={erro("eventoTrabalhoId")}>
              <NativeSelect
                id="funcao-sigla"
                name="eventoTrabalhoId"
                defaultValue={estado.valores?.eventoTrabalhoId ?? funcao?.eventoTrabalhoId ?? ""}
                aria-invalid={Boolean(erro("eventoTrabalhoId"))}
              >
                <option value="">A padrão</option>
                {eventosDeTrabalho.map((evento) => (
                  <option key={evento.id} value={evento.id}>
                    {evento.codigo} — {evento.rotulo}
                  </option>
                ))}
              </NativeSelect>
            </Campo>

            <Campo
              rotulo="Observação"
              id="funcao-observacao"
              erro={erro("observacao")}
              className="col-span-2"
            >
              <Input
                id="funcao-observacao"
                name="observacao"
                defaultValue={estado.valores?.observacao ?? funcao?.observacao ?? ""}
                placeholder="Seg a qui 07:00 às 17:00 · sex folga"
                aria-invalid={Boolean(erro("observacao"))}
              />
            </Campo>

            {sigla ? null : (
              <p className="text-muted-foreground col-span-2 -mt-1 text-xs">
                A sigla é a que o previsto escreve nos dias de trabalho: D num turno diurno, N num
                noturno.
              </p>
            )}
          </form>

          {funcao ? (
            <>
              <VigenciasDaTurma
                funcaoId={funcao.id}
                turma="escala"
                vigenciasDaFuncao={funcao.vigencias}
                escalas={escalas}
                periodo={periodo}
                abrirNova={recemCriada}
              />
              <VigenciasDaTurma
                funcaoId={funcao.id}
                turma="contraescala"
                vigenciasDaFuncao={funcao.vigencias}
                escalas={escalas}
                periodo={periodo}
              />
            </>
          ) : (
            <p className="text-muted-foreground">
              A escala da função se define logo depois de salvar.
            </p>
          )}
        </div>

        <SheetFooter className="flex-row items-center border-t">
          {funcao ? (
            funcao.ativa ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive"
                disabled={pendente}
                onClick={() => setConfirmando(true)}
              >
                Desativar função
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                disabled={pendente}
                onClick={() => enviarSituacao(true)}
              >
                Reativar função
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
            Salvar função
          </Button>
        </SheetFooter>

        {funcao ? (
          <Confirmacao
            aberta={confirmando}
            aoMudar={setConfirmando}
            pergunta={`Desativar a função ${funcao.nome}?`}
            consequencia="Ela deixa de virar faixa na grade do posto. O que já foi preenchido continua gravado, e reativar a traz de volta."
            verbo="Desativar"
            perigo
            pendente={pendente}
            aoConfirmar={() => {
              setConfirmando(false);
              enviarSituacao(false);
            }}
          />
        ) : null}
      </SheetContent>
    </Sheet>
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
    <div
      className={
        className ? `flex min-w-0 flex-col gap-1.5 ${className}` : "flex min-w-0 flex-col gap-1.5"
      }
    >
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {erro ? <p className="text-destructive text-xs">{erro}</p> : null}
    </div>
  );
}
