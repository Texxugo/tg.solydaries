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
import {
  atualizarFuncionario,
  criarFuncionario,
  definirAtivo,
} from "@/features/funcionarios/actions";
import { formatarCpf } from "@/features/funcionarios/cpf";
import { seloDoFuncionario } from "@/features/funcionarios/selo";
import { SITUACOES } from "@/features/funcionarios/situacoes";
import {
  estadoInicialAtualizarFuncionario,
  estadoInicialCriarFuncionario,
  estadoInicialDefinirAtivo,
  ROTA_FUNCIONARIOS,
  type AfastamentoResumo,
  type EmpresaResumo,
  type ErrosDoFuncionario,
  type FuncionarioResumo,
  type ValoresDoFuncionario,
} from "@/features/funcionarios/types";
import { nomeParaExibir } from "@/lib/nome";
import { cn } from "@/lib/utils";

import { Afastamentos } from "./afastamentos";
import { JornadaEContato } from "./jornada-e-contato";

const ID_DO_FORMULARIO = "formulario-funcionario";

/** Ctrl+Enter envia o formulario da pagina, de qualquer campo. */
function useSalvarComAtalho(formulario: React.RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key === "Enter" && (evento.ctrlKey || evento.metaKey)) {
        // O painel de afastamento tem o proprio formulario e o proprio atalho.
        if ((evento.target as HTMLElement | null)?.closest("[role=dialog]")) {
          return;
        }

        evento.preventDefault();
        formulario.current?.requestSubmit();
      }
    }

    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [formulario]);
}

function BotaoSalvar({ pendente }: { pendente: boolean }) {
  return (
    <Button type="submit" form={ID_DO_FORMULARIO} size="sm" disabled={pendente}>
      {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
      Salvar
      <Tecla className="border-white/30 bg-white/15 text-white">Ctrl Enter</Tecla>
    </Button>
  );
}

/**
 * A ficha de quem ja existe: na coluna principal, os dados da folha (um
 * formulario, Salvar na barra) e os afastamentos; ao lado, jornada e contato,
 * que salvam ao alterar. Sem abas e sem cartoes.
 */
export function FichaFuncionario({
  funcionario,
  empresas,
  escalas,
  afastamentos,
  hoje,
}: {
  funcionario: FuncionarioResumo;
  empresas: readonly EmpresaResumo[];
  escalas: readonly EscalaParaAtribuicao[];
  afastamentos: readonly AfastamentoResumo[];
  hoje: string;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, formAction, pendente] = useActionState(
    atualizarFuncionario,
    estadoInicialAtualizarFuncionario,
  );
  useSalvarComAtalho(formulario);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    } else if (estado.status === "error") {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  const selo = seloDoFuncionario(funcionario);
  const nome = nomeParaExibir(funcionario.nome);

  return (
    <>
      <BarraDaPagina
        trilha={[nome]}
        contagem={
          selo ? (
            <ChipSituacao tom={funcionario.ativo ? "aviso" : "neutro"}>{selo}</ChipSituacao>
          ) : null
        }
        acoes={
          <>
            <BotaoSalvar pendente={pendente} />
            <MenuDoFuncionario funcionario={funcionario} nome={nome} />
          </>
        }
      />

      <div className="mx-auto flex w-full max-w-[1040px] items-start gap-8 px-6 pt-24 pb-16">
        <div className="flex max-w-[720px] min-w-0 flex-1 flex-col gap-10">
          <form
            id={ID_DO_FORMULARIO}
            ref={formulario}
            action={formAction}
            className="flex flex-col gap-3"
          >
            <input type="hidden" name="funcionarioId" value={funcionario.id} />
            <div>
              <h2 className="font-semibold">Dados da folha</h2>
              <p className="text-muted-foreground text-xs">
                A próxima importação sobrescreve o que for corrigido aqui.
              </p>
            </div>
            <CamposDaFolha
              // Remonta com os dados novos depois do `refresh()`: campo nao
              // controlado ignora `defaultValue` novo.
              key={JSON.stringify(funcionario)}
              empresas={empresas}
              valores={{
                empresaId: funcionario.empresaId,
                matricula: funcionario.matricula,
                nome: funcionario.nome,
                cpf: formatarCpf(funcionario.cpf),
                cargo: funcionario.cargo ?? "",
                admissao: funcionario.admissao ?? "",
                situacao: String(funcionario.situacao),
              }}
              erros={estado.erros}
            />
          </form>

          <Afastamentos
            funcionarioId={funcionario.id}
            nome={nome}
            afastamentos={afastamentos}
            hoje={hoje}
          />
        </div>

        <JornadaEContato funcionario={funcionario} escalas={escalas} hoje={hoje} />
      </div>
    </>
  );
}

/**
 * O cadastro novo: a mesma pagina, sem afastamentos. Aqui jornada e contato vao
 * no mesmo envio — nao ha a quem gravar antes de a pessoa existir —, entao o
 * bloco lateral fica dentro do formulario. Salvo, a action leva para a ficha.
 */
export function NovoFuncionario({
  empresas,
  escalas,
  hoje,
}: {
  empresas: readonly EmpresaResumo[];
  escalas: readonly EscalaParaAtribuicao[];
  hoje: string;
}) {
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, formAction, pendente] = useActionState(
    criarFuncionario,
    estadoInicialCriarFuncionario,
  );
  useSalvarComAtalho(formulario);

  useEffect(() => {
    if (estado.status === "error") {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  return (
    <>
      <BarraDaPagina
        trilha={["Novo funcionário"]}
        acoes={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link href={ROTA_FUNCIONARIOS}>Cancelar</Link>
            </Button>
            <BotaoSalvar pendente={pendente} />
          </>
        }
      />

      <form
        id={ID_DO_FORMULARIO}
        ref={formulario}
        action={formAction}
        className="mx-auto flex w-full max-w-[1040px] items-start gap-8 px-6 pt-24 pb-16"
      >
        <div className="flex max-w-[720px] min-w-0 flex-1 flex-col gap-3">
          <h2 className="font-semibold">Dados da folha</h2>
          <CamposDaFolha
            // A recusa devolve o que foi digitado; a chave remonta os campos com ele.
            key={JSON.stringify(estado.valores ?? {})}
            empresas={empresas}
            valores={estado.valores}
            erros={estado.erros}
          />
        </div>

        <JornadaEContato
          key={JSON.stringify(estado.valores ?? {})}
          funcionario={null}
          escalas={escalas}
          hoje={hoje}
          erros={estado.erros}
        />
      </form>
    </>
  );
}

/**
 * Os dados que a folha conhece: empresa, matricula, nome, CPF, cargo, admissao
 * e situacao. Nao controlados (`defaultValue`): quem os remonta depois de uma
 * gravacao e a `key` de fora.
 */
function CamposDaFolha({
  empresas,
  valores,
  erros,
}: {
  empresas: readonly EmpresaResumo[];
  valores?: Partial<ValoresDoFuncionario>;
  erros?: ErrosDoFuncionario;
}) {
  const erro = (campo: keyof ValoresDoFuncionario) => erros?.[campo]?.[0];

  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-3">
      <Campo rotulo="Nome" id="nome" erro={erro("nome")} className="col-span-2">
        <Input
          id="nome"
          name="nome"
          defaultValue={valores?.nome}
          aria-invalid={Boolean(erro("nome"))}
        />
      </Campo>

      <Campo rotulo="Empresa" id="empresaId" erro={erro("empresaId")}>
        <NativeSelect
          id="empresaId"
          name="empresaId"
          defaultValue={valores?.empresaId ?? ""}
          aria-invalid={Boolean(erro("empresaId"))}
        >
          <option value="">Selecione</option>
          {empresas.map((empresa) => (
            <option key={empresa.id} value={empresa.id}>
              {nomeParaExibir(empresa.nome)}
              {empresa.ativa ? "" : " (inativa)"}
            </option>
          ))}
        </NativeSelect>
      </Campo>

      <Campo rotulo="Matrícula" id="matricula" erro={erro("matricula")}>
        <Input
          id="matricula"
          name="matricula"
          defaultValue={valores?.matricula}
          aria-invalid={Boolean(erro("matricula"))}
        />
      </Campo>

      <Campo rotulo="CPF" id="cpf" erro={erro("cpf")}>
        <Input
          id="cpf"
          name="cpf"
          inputMode="numeric"
          placeholder="000.000.000-00"
          defaultValue={valores?.cpf}
          aria-invalid={Boolean(erro("cpf"))}
        />
      </Campo>

      <Campo rotulo="Cargo" id="cargo" erro={erro("cargo")}>
        <Input
          id="cargo"
          name="cargo"
          defaultValue={valores?.cargo}
          aria-invalid={Boolean(erro("cargo"))}
        />
      </Campo>

      <Campo rotulo="Admissão" id="admissao" erro={erro("admissao")}>
        <Input
          id="admissao"
          name="admissao"
          type="date"
          defaultValue={valores?.admissao}
          aria-invalid={Boolean(erro("admissao"))}
        />
      </Campo>

      <Campo rotulo="Situação na folha" id="situacao" erro={erro("situacao")}>
        <NativeSelect
          id="situacao"
          name="situacao"
          defaultValue={valores?.situacao ?? "1"}
          aria-invalid={Boolean(erro("situacao"))}
        >
          {SITUACOES.map((situacao) => (
            <option key={situacao.codigo} value={situacao.codigo}>
              {situacao.codigo} — {situacao.rotulo}
            </option>
          ))}
        </NativeSelect>
      </Campo>
    </div>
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
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {erro ? <p className="text-destructive text-xs">{erro}</p> : null}
    </div>
  );
}

/** O "⋯" da barra: desativar (com confirmacao) ou reativar. */
function MenuDoFuncionario({
  funcionario,
  nome,
}: {
  funcionario: FuncionarioResumo;
  nome: string;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const formulario = useRef<HTMLFormElement>(null);
  const [estado, formAction, pendente] = useActionState(definirAtivo, estadoInicialDefinirAtivo);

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
        <input type="hidden" name="funcionarioId" value={funcionario.id} />
        <input type="hidden" name="ativo" value={funcionario.ativo ? "false" : "true"} />
      </form>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Mais ações">
            <MoreHorizontal aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {funcionario.ativo ? (
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirmando(true)}>
              Desativar funcionário
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => formulario.current?.requestSubmit()}>
              Reativar funcionário
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Confirmacao
        aberta={confirmando}
        aoMudar={setConfirmando}
        pergunta={`Desativar ${nome}?`}
        consequencia="Sai da lista padrão e das buscas de quem cobre um dia. O histórico fica, e dá para reativar depois."
        verbo="Desativar funcionário"
        pendente={pendente}
        aoConfirmar={() => formulario.current?.requestSubmit()}
      />
    </>
  );
}
