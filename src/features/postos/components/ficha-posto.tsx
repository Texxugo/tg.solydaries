"use client";

import { LoaderCircle, MoreHorizontal } from "lucide-react";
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
import { NativeSelect } from "@/components/ui/native-select";
import type { EscalaParaAtribuicao } from "@/features/escalas/types";
import type { EventoDaGrade } from "@/features/eventos/types";
import type { EmpresaResumo } from "@/features/funcionarios/types";
import { criarPosto, definirAtivoPosto } from "@/features/postos/actions";
import {
  estadoInicialCriarPosto,
  estadoInicialDefinirAtivoPosto,
  ROTA_POSTOS,
  type GrupoDeContato,
  type PeriodoDaPrevia,
  type PostoResumo,
} from "@/features/postos/types";
import { nomeParaExibir } from "@/lib/nome";

import { DadosEResponsavel } from "./dados-e-responsavel";
import { FuncoesDoPosto } from "./funcoes-do-posto";
import { GrupoDeContatoDoPosto } from "./grupo-de-contato";

/**
 * A ficha do posto, sem abas e sem cartoes de secao: na coluna principal as
 * funcoes (cartoes que abrem o painel lateral) e o grupo de contato; ao lado,
 * os dados e o responsavel, que salvam ao alterar. Desativar e o "⋯" da barra.
 */
export function FichaPosto({
  posto,
  empresas,
  eventosDeTrabalho,
  grupo,
  escalas,
  periodo,
}: {
  posto: PostoResumo;
  empresas: readonly EmpresaResumo[];
  eventosDeTrabalho: readonly EventoDaGrade[];
  grupo: GrupoDeContato;
  /** As escalas ativas, que as vigencias das funcoes escolhem. */
  escalas: readonly EscalaParaAtribuicao[];
  periodo: PeriodoDaPrevia;
}) {
  return (
    <>
      <BarraDaPagina
        trilha={[`${posto.codigo} ${posto.nome}`]}
        contagem={posto.ativo ? null : <ChipSituacao tom="neutro">Inativo</ChipSituacao>}
        acoes={<MenuDoPosto posto={posto} />}
      />

      <div className="mx-auto flex w-full max-w-[1040px] items-start gap-8 px-6 pt-24 pb-16">
        <div className="flex max-w-[720px] min-w-0 flex-1 flex-col gap-10">
          <FuncoesDoPosto
            posto={posto}
            eventosDeTrabalho={eventosDeTrabalho}
            escalas={escalas}
            periodo={periodo}
          />
          <GrupoDeContatoDoPosto postoId={posto.id} grupo={grupo} />
        </div>

        <DadosEResponsavel
          // Remonta com o que o servidor gravou: os campos partem do valor inicial.
          key={[posto.codigo, posto.nome, posto.empresaId, grupo.responsavel?.id].join("|")}
          posto={posto}
          empresas={empresas}
          responsavel={grupo.responsavel}
        />
      </div>
    </>
  );
}

/** O "⋯" da barra: desativar (com confirmacao) ou reativar. */
function MenuDoPosto({ posto }: { posto: PostoResumo }) {
  const [confirmando, setConfirmando] = useState(false);
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, formAction, pendente] = useActionState(
    definirAtivoPosto,
    estadoInicialDefinirAtivoPosto,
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

  return (
    <>
      <form ref={formulario} action={formAction} hidden>
        <input type="hidden" name="postoId" value={posto.id} />
        <input type="hidden" name="ativo" value={posto.ativo ? "false" : "true"} />
      </form>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Mais ações">
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {posto.ativo ? (
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirmando(true)}>
              Desativar posto
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => formulario.current?.requestSubmit()}>
              Reativar posto
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Confirmacao
        aberta={confirmando}
        aoMudar={setConfirmando}
        pergunta={`Desativar ${posto.codigo}?`}
        consequencia="Sai da escala dos postos e das listas de escolha. O que já foi preenchido fica, e dá para reativar depois."
        verbo="Desativar posto"
        pendente={pendente}
        aoConfirmar={() => formulario.current?.requestSubmit()}
      />
    </>
  );
}

const ID_DO_FORMULARIO = "formulario-posto";

/**
 * O cadastro novo: so os dados. Funcoes e grupo aparecem depois de criado — a
 * action leva para a ficha.
 */
export function NovoPosto({ empresas }: { empresas: readonly EmpresaResumo[] }) {
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, formAction, pendente] = useActionState(criarPosto, estadoInicialCriarPosto);

  useEffect(() => {
    if (estado.status === "error" && !estado.erros) {
      toast.error(estado.mensagem);
    }
  }, [estado]);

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

  const erro = (campo: "codigo" | "nome" | "empresaId") => estado.erros?.[campo]?.[0];

  return (
    <>
      <BarraDaPagina
        trilha={["Novo posto"]}
        acoes={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link href={ROTA_POSTOS}>Cancelar</Link>
            </Button>
            <Button type="submit" form={ID_DO_FORMULARIO} size="sm" disabled={pendente}>
              {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
              Salvar
              <Tecla className="border-white/30 bg-white/15 text-white">Ctrl Enter</Tecla>
            </Button>
          </>
        }
      />

      <form
        id={ID_DO_FORMULARIO}
        ref={formulario}
        action={formAction}
        // A recusa devolve o que foi digitado; a chave remonta os campos com ele.
        key={JSON.stringify(estado.valores ?? {})}
        className="mx-auto flex w-full max-w-[560px] flex-col gap-3 px-6 pt-24 pb-16"
      >
        <div>
          <h2 className="font-semibold">Dados do posto</h2>
          <p className="text-muted-foreground text-xs">
            Funções e grupo de contato entram na ficha, depois de salvar.
          </p>
        </div>

        <div className="grid grid-cols-[120px_1fr] gap-3">
          <Campo rotulo="Código" id="codigo" erro={erro("codigo")}>
            <Input
              id="codigo"
              name="codigo"
              defaultValue={estado.valores?.codigo}
              placeholder="GP01"
              className="font-mono uppercase"
              aria-invalid={Boolean(erro("codigo"))}
              autoFocus
            />
          </Campo>
          <Campo rotulo="Nome" id="nome" erro={erro("nome")}>
            <Input
              id="nome"
              name="nome"
              defaultValue={estado.valores?.nome}
              placeholder="Base operacional"
              aria-invalid={Boolean(erro("nome"))}
            />
          </Campo>
          <Campo rotulo="Empresa" id="empresaId" erro={erro("empresaId")} className="col-span-2">
            <NativeSelect
              id="empresaId"
              name="empresaId"
              defaultValue={estado.valores?.empresaId ?? ""}
              aria-invalid={Boolean(erro("empresaId"))}
            >
              <option value="">Sem empresa</option>
              {empresas
                .filter((empresa) => empresa.ativa)
                .map((empresa) => (
                  <option key={empresa.id} value={empresa.id}>
                    {nomeParaExibir(empresa.nome)}
                  </option>
                ))}
            </NativeSelect>
          </Campo>
        </div>
      </form>
    </>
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
