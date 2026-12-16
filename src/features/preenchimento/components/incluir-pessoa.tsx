"use client";

import { LoaderCircle, SquareDashed, UserPlus } from "lucide-react";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Separator } from "@/components/ui/separator";
import {
  incluirFreelancer,
  incluirFuncionario,
  incluirVaga,
} from "@/features/preenchimento/actions";
import {
  estadoInicialIncluirPessoa,
  type IncluirPessoaState,
  type FreelancerDisponivel,
  type FuncaoParaInclusao,
  type PessoaDisponivel,
} from "@/features/preenchimento/types";

/**
 * Quem entra no bloco: um funcionario ja cadastrado, ou um freelancer que
 * nasce aqui.
 *
 * Dois formularios, e nao um com um seletor de tipo: as duas coisas pedem
 * campos diferentes (uma escolhe, a outra digita) e recusam por motivos
 * diferentes. Um so obrigaria a esconder metade dos campos o tempo todo, e
 * campo escondido continua sendo campo postado.
 *
 * Um terceiro, embaixo, abre a **vaga sem efetivo**: o lugar da escala que
 * ninguem cobre, sem funcionario ficticio. Quem entra depois escolhe a vaga que
 * ocupa (a primeira aberta, por padrao) e a data, e a vaga termina na vespera.
 */
export function IncluirPessoa({
  competenciaId,
  periodo,
  funcoes,
  disponiveis,
  freelancers,
}: {
  /**
   * Competencia em que a tela foi desenhada. A inclusao nao tem data que
   * denuncie uma tela aberta antes de a consulta ser encerrada, entao a action
   * confere este id e recusa se a competencia em vigor mudou.
   */
  competenciaId: string;
  /** O primeiro e o ultimo dia da competencia: o "a partir de" fica dentro dele. */
  periodo: { inicio: string; fim: string };
  /** As funcoes do posto: a pessoa entra em uma delas, e nao no posto inteiro. */
  funcoes: readonly FuncaoParaInclusao[];
  disponiveis: readonly PessoaDisponivel[];
  /** So para a lista de sugestoes: digitar um nome que ja existe reaproveita o cadastro. */
  freelancers: readonly FreelancerDisponivel[];
}) {
  if (funcoes.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Este posto não tem função ativa nenhuma — não há em que turno escalar alguém. Cadastre uma
        em Postos.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <FuncionarioForm
        competenciaId={competenciaId}
        periodo={periodo}
        funcoes={funcoes}
        disponiveis={disponiveis}
      />

      <Separator />

      <FreelancerForm
        competenciaId={competenciaId}
        periodo={periodo}
        funcoes={funcoes}
        freelancers={freelancers}
      />

      <Separator />

      <VagaForm competenciaId={competenciaId} periodo={periodo} funcoes={funcoes} />
    </div>
  );
}

/**
 * Em qual funcao a pessoa entra.
 *
 * O campo existe porque a grade e do posto inteiro: sem ele, a inclusao teria
 * de adivinhar o turno. Com uma funcao so, ele vira um `hidden` — perguntar o
 * obvio e ruido no formulario que mais se usa no dia a dia.
 */
function CampoFuncao({
  funcoes,
  prefixo,
}: {
  funcoes: readonly FuncaoParaInclusao[];
  prefixo: string;
}) {
  if (funcoes.length === 1) {
    return <input type="hidden" name="funcaoId" value={funcoes[0].id} />;
  }

  return (
    <div className="min-w-48 space-y-2">
      <Label htmlFor={`${prefixo}-funcaoId`}>Função</Label>
      <NativeSelect id={`${prefixo}-funcaoId`} name="funcaoId" defaultValue={funcoes[0].id}>
        {funcoes.map((funcao) => (
          <option key={funcao.id} value={funcao.id}>
            {funcao.nome}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/**
 * A partir de quando a pessoa entra, e qual vaga sem efetivo ela ocupa. Igual
 * nos dois formularios de pessoa: os dois entram na funcao do mesmo jeito.
 *
 * A vaga so aparece quando a funcao tem uma aberta, e ja vem escolhida — e o
 * caso comum. "Nenhuma" e quem entra como mais uma pessoa da funcao.
 */
function CamposDaEntrada({
  prefixo,
  periodo,
  funcoes,
  estado,
}: {
  prefixo: string;
  periodo: { inicio: string; fim: string };
  funcoes: readonly FuncaoParaInclusao[];
  estado: IncluirPessoaState;
}) {
  // A inclusao abre por funcao (o rodape de cada faixa): as vagas sao as dela.
  const vagas = funcoes.length === 1 ? funcoes[0].vagas : [];

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-40 space-y-2">
        <Label htmlFor={`${prefixo}-inicio`}>A partir de</Label>
        <Input
          id={`${prefixo}-inicio`}
          name="inicio"
          type="date"
          min={periodo.inicio}
          max={periodo.fim}
          aria-invalid={Boolean(estado.erros?.inicio)}
        />
      </div>
      {vagas.length > 0 ? (
        <div className="min-w-48 flex-1 space-y-2">
          <Label htmlFor={`${prefixo}-vagaId`}>Ocupa a vaga</Label>
          <NativeSelect id={`${prefixo}-vagaId`} name="vagaId" defaultValue={vagas[0].id}>
            {vagas.map((vaga) => (
              <option key={vaga.id} value={vaga.id}>
                {vaga.descricao}
              </option>
            ))}
            <option value="">Nenhuma — entra como mais uma pessoa</option>
          </NativeSelect>
        </div>
      ) : null}
      <p className="text-muted-foreground w-full text-xs">
        {estado.erros?.inicio ? (
          <span className="text-destructive">{estado.erros.inicio[0]}</span>
        ) : vagas.length > 0 ? (
          "Em branco: desde o primeiro dia. Com a data, o sem efetivo termina na véspera."
        ) : (
          "Em branco: desde o primeiro dia da competência."
        )}
      </p>
    </div>
  );
}

function FuncionarioForm({
  competenciaId,
  periodo,
  funcoes,
  disponiveis,
}: {
  competenciaId: string;
  periodo: { inicio: string; fim: string };
  funcoes: readonly FuncaoParaInclusao[];
  disponiveis: readonly PessoaDisponivel[];
}) {
  const [estado, formAction, pendente] = useActionState(
    incluirFuncionario,
    estadoInicialIncluirPessoa,
  );

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    }

    if (estado.status === "error" && !estado.erros) {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  if (disponiveis.length === 0) {
    return <p className="text-muted-foreground text-sm">Nenhum funcionário ativo cadastrado.</p>;
  }

  return (
    <form key={estado.chave ?? "novo"} action={formAction} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="competenciaId" value={competenciaId} />
        <CampoFuncao funcoes={funcoes} prefixo="funcionario" />

        <div className="min-w-64 flex-1 space-y-2">
          <Label htmlFor="funcionarioId">Funcionário</Label>
          {/* `<select>` nativo mesmo com centenas de opcoes: o navegador ja busca
            por digitacao dentro dele, e trocar por um menu do Radix custaria a
            navegacao sem JavaScript que o resto do portal preserva. */}
          <NativeSelect
            id="funcionarioId"
            name="funcionarioId"
            defaultValue=""
            aria-invalid={Boolean(estado.erros?.funcionarioId)}
            aria-describedby={estado.erros?.funcionarioId ? "funcionarioId-erro" : undefined}
          >
            <option value="" disabled>
              Selecione
            </option>
            {disponiveis.map((pessoa) => (
              <option key={pessoa.id} value={pessoa.id}>
                {pessoa.nome}
                {pessoa.identificacao ? ` (${pessoa.identificacao})` : ""}
                {pessoa.empresaNome ? ` — ${pessoa.empresaNome}` : ""}
              </option>
            ))}
          </NativeSelect>
          {estado.erros?.funcionarioId ? (
            <p id="funcionarioId-erro" className="text-destructive text-sm">
              {estado.erros.funcionarioId[0]}
            </p>
          ) : null}
        </div>

        <Button type="submit" variant="secondary" disabled={pendente}>
          {pendente ? <LoaderCircle className="animate-spin" /> : <UserPlus aria-hidden />}
          {pendente ? "Incluindo…" : "Incluir na escala"}
        </Button>
      </div>
      <CamposDaEntrada prefixo="funcionario" periodo={periodo} funcoes={funcoes} estado={estado} />
    </form>
  );
}

function FreelancerForm({
  competenciaId,
  periodo,
  funcoes,
  freelancers,
}: {
  competenciaId: string;
  periodo: { inicio: string; fim: string };
  funcoes: readonly FuncaoParaInclusao[];
  freelancers: readonly FreelancerDisponivel[];
}) {
  const [estado, formAction, pendente] = useActionState(
    incluirFreelancer,
    estadoInicialIncluirPessoa,
  );

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    }

    if (estado.status === "error" && !estado.erros) {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  return (
    <form key={estado.chave ?? "novo"} action={formAction} className="space-y-3">
      <input type="hidden" name="competenciaId" value={competenciaId} />
      {/* Sugere os ja cadastrados para que o mesmo freela nao vire dois
          registros por causa de uma letra. Fora da coluna do campo: dentro, o
          `space-y` dava margem ao input (ele deixava de ser o ultimo filho) e o
          rotulo "Freelancer" subia em relacao aos vizinhos. */}
      <datalist id="freelancers-cadastrados">
        {freelancers.map((pessoa) => (
          <option key={pessoa.id} value={pessoa.nome} />
        ))}
      </datalist>
      <div className="flex flex-wrap items-end gap-3">
        <CampoFuncao funcoes={funcoes} prefixo="freelancer" />

        <div className="min-w-56 flex-1 space-y-2">
          <Label htmlFor="freelancer-nome">Freelancer</Label>
          <Input
            id="freelancer-nome"
            name="nome"
            list="freelancers-cadastrados"
            autoComplete="off"
            placeholder="Nome de quem vai cobrir"
            aria-invalid={Boolean(estado.erros?.nome)}
            aria-describedby={estado.erros?.nome ? "freelancer-nome-erro" : undefined}
          />
          {estado.erros?.nome ? (
            <p id="freelancer-nome-erro" className="text-destructive text-sm">
              {estado.erros.nome[0]}
            </p>
          ) : null}
        </div>

        <div className="w-32 space-y-2">
          <Label htmlFor="freelancer-codigo">Código</Label>
          <Input
            id="freelancer-codigo"
            name="codigo"
            maxLength={20}
            className="font-mono uppercase"
            placeholder="606"
            aria-invalid={Boolean(estado.erros?.codigo)}
            aria-describedby={estado.erros?.codigo ? "freelancer-codigo-erro" : undefined}
          />
          {estado.erros?.codigo ? (
            <p id="freelancer-codigo-erro" className="text-destructive text-sm">
              {estado.erros.codigo[0]}
            </p>
          ) : null}
        </div>

        <Button type="submit" variant="secondary" disabled={pendente}>
          {pendente ? <LoaderCircle className="animate-spin" /> : <UserPlus aria-hidden />}
          {pendente ? "Incluindo…" : "Incluir freelancer"}
        </Button>
      </div>
      <CamposDaEntrada prefixo="freelancer" periodo={periodo} funcoes={funcoes} estado={estado} />
    </form>
  );
}

/**
 * Abre o lugar descoberto: a linha "Sem efetivo", sem pessoa. A data e para a
 * vaga que abre no meio do mes — alguem saiu, e o turno ficou sem ninguem.
 */
function VagaForm({
  competenciaId,
  periodo,
  funcoes,
}: {
  competenciaId: string;
  periodo: { inicio: string; fim: string };
  funcoes: readonly FuncaoParaInclusao[];
}) {
  const [estado, formAction, pendente] = useActionState(incluirVaga, estadoInicialIncluirPessoa);

  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    }

    if (estado.status === "error" && !estado.erros?.inicio) {
      toast.error(estado.mensagem);
    }
  }, [estado]);

  return (
    <form key={estado.chave ?? "novo"} action={formAction} className="space-y-2">
      <input type="hidden" name="competenciaId" value={competenciaId} />
      <p className="text-sm font-medium">Sem efetivo</p>
      <p className="text-muted-foreground text-xs">
        O turno sem ninguém alocado. Fica na grade como vaga, e quem entrar depois a ocupa.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <CampoFuncao funcoes={funcoes} prefixo="vaga" />
        <div className="w-40 space-y-2">
          <Label htmlFor="vaga-inicio">A partir de</Label>
          <Input
            id="vaga-inicio"
            name="inicio"
            type="date"
            min={periodo.inicio}
            max={periodo.fim}
            aria-invalid={Boolean(estado.erros?.inicio)}
          />
        </div>
        <Button type="submit" variant="outline" disabled={pendente}>
          {pendente ? <LoaderCircle className="animate-spin" /> : <SquareDashed aria-hidden />}
          {pendente ? "Abrindo…" : "Abrir vaga sem efetivo"}
        </Button>
      </div>
      {estado.erros?.inicio ? (
        <p className="text-destructive text-xs">{estado.erros.inicio[0]}</p>
      ) : null}
    </form>
  );
}
