"use client";

import { LoaderCircle, MoreHorizontal, Plus, X } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Tecla } from "@/components/tecla";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import type { EfetivoComportamento } from "@/db/schema";
import {
  definirSituacaoLocal,
  definirSituacaoTipo,
  salvarLocal,
  salvarTipoDeExcecao,
} from "@/features/efetivos/actions";
import {
  COMPORTAMENTOS,
  IDS_COMPORTAMENTOS,
  estadoInicialCatalogo,
  type Catalogo,
  type CatalogoState,
  type ItemDoCatalogo,
} from "@/features/efetivos/types";
import { cn } from "@/lib/utils";

/**
 * As actions e os textos de cada cadastro. Referencias de modulo, e nao props:
 * o par fica mais claro aqui, ao lado de quem o usa.
 */
const ACOES: Record<
  Catalogo,
  {
    salvar: (estado: CatalogoState, formData: FormData) => Promise<CatalogoState>;
    situacao: (estado: CatalogoState, formData: FormData) => Promise<CatalogoState>;
    titulo: string;
    novo: string;
    exemplo: string;
    vazio: string;
  }
> = {
  locais: {
    salvar: salvarLocal,
    situacao: definirSituacaoLocal,
    titulo: "Locais",
    novo: "Novo local",
    exemplo: "Garagem",
    vazio: "Nenhum local ativo.",
  },
  tipos: {
    salvar: salvarTipoDeExcecao,
    situacao: definirSituacaoTipo,
    titulo: "Tipos de exceção",
    novo: "Novo tipo",
    exemplo: "Treinamento",
    vazio: "Nenhum tipo ativo.",
  },
};

/** Avisa pelo toast o que nao tem campo onde aparecer. */
function useAvisos(estado: CatalogoState, aoSalvar?: () => void) {
  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
      aoSalvar?.();
    }

    if (estado.status === "error" && !estado.erros) {
      toast.error(estado.mensagem);
    }
    // `aoSalvar` fica de fora: so a resposta nova deve disparar o aviso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);
}

/**
 * Um dos dois catalogos (locais ou tipos de excecao): a lista dos ativos, a
 * inclusao no pe e os inativos escondidos atras de "N inativos". Um nome so
 * nao pede painel lateral: editar e clicar no nome, incluir e a faixa no pe.
 */
export function CatalogoEfetivo({
  catalogo,
  itens,
}: {
  catalogo: Catalogo;
  itens: ItemDoCatalogo[];
}) {
  const { titulo, novo, vazio } = ACOES[catalogo];
  const [incluindo, setIncluindo] = useState(false);
  const [comInativos, setComInativos] = useState(false);

  const ativos = itens.filter((item) => item.ativo);
  const inativos = itens.filter((item) => !item.ativo);

  return (
    <section className="min-w-0 flex-1" aria-label={titulo}>
      <header className="flex items-baseline gap-2 border-b pb-2">
        <h2 className="font-medium">{titulo}</h2>
        <span className="text-muted-foreground tabular-nums">{ativos.length}</span>
      </header>

      {ativos.length === 0 ? (
        <p className="text-muted-foreground border-b px-2 py-3">{vazio}</p>
      ) : (
        <ul className="divide-y border-b">
          {ativos.map((item) => (
            <LinhaDoCatalogo key={`${item.id}-${item.nome}`} catalogo={catalogo} item={item} />
          ))}
        </ul>
      )}

      {incluindo ? (
        <NovoItem catalogo={catalogo} aoFechar={() => setIncluindo(false)} />
      ) : (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground mt-1"
          onClick={() => setIncluindo(true)}
        >
          <Plus aria-hidden />
          {novo}
        </Button>
      )}

      {inativos.length > 0 ? (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setComInativos((atual) => !atual)}
            aria-expanded={comInativos}
            className="text-muted-foreground hover:text-foreground px-2 text-xs"
          >
            {comInativos
              ? "Esconder inativos"
              : `${inativos.length} inativo${inativos.length === 1 ? "" : "s"}`}
          </button>

          {comInativos ? (
            <ul className="mt-1 divide-y border-y">
              {inativos.map((item) => (
                <LinhaInativa key={item.id} catalogo={catalogo} item={item} />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/** O que a linha diz do tipo: o comportamento, em cinza ao lado do nome. */
function Comportamento({ item }: { item: ItemDoCatalogo }) {
  return item.comportamento ? (
    <span className="text-muted-foreground shrink-0 truncate">
      {COMPORTAMENTOS[item.comportamento].rotulo}
    </span>
  ) : null;
}

function LinhaDoCatalogo({ catalogo, item }: { catalogo: Catalogo; item: ItemDoCatalogo }) {
  const { salvar, situacao } = ACOES[catalogo];
  const [editando, setEditando] = useState(false);
  const [estadoNome, salvarNome, salvandoNome] = useActionState(salvar, estadoInicialCatalogo);
  const [estadoSituacao, mudarSituacao, mudando] = useActionState(situacao, estadoInicialCatalogo);

  useAvisos(estadoNome, () => setEditando(false));
  useAvisos(estadoSituacao);

  function desativar() {
    const dados = new FormData();
    dados.set("id", item.id);
    dados.set("ativo", "false");
    startTransition(() => mudarSituacao(dados));
  }

  if (editando) {
    return (
      <li className="px-2 py-1.5">
        <form action={salvarNome} className="flex items-center gap-2">
          <input type="hidden" name="id" value={item.id} />
          <Input
            key={`nome-${estadoNome.versao ?? 0}`}
            name="nome"
            aria-label="Nome"
            defaultValue={estadoNome.valores?.nome ?? item.nome}
            aria-invalid={Boolean(estadoNome.erros?.nome)}
            className="h-7 min-w-0 flex-1"
            autoComplete="off"
            autoFocus
            onFocus={(campo) => campo.currentTarget.select()}
            required
            onKeyDown={(tecla) => {
              if (tecla.key === "Escape") {
                tecla.preventDefault();
                setEditando(false);
              }
            }}
          />
          {salvandoNome ? (
            <LoaderCircle className="text-muted-foreground size-4 animate-spin" aria-hidden />
          ) : null}
          <Comportamento item={item} />
        </form>
        <p
          className={cn(
            "mt-1 flex items-center gap-1 text-xs",
            estadoNome.erros?.nome ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {estadoNome.erros?.nome ? (
            estadoNome.erros.nome[0]
          ) : (
            <>
              <Tecla>Enter</Tecla> grava · <Tecla>Esc</Tecla> cancela
            </>
          )}
        </p>
      </li>
    );
  }

  return (
    <li className="group hover:bg-muted/40 flex h-9 items-center gap-2 px-2">
      <button
        type="button"
        onClick={() => setEditando(true)}
        title="Clique para renomear"
        className="min-w-0 truncate text-left font-medium hover:underline"
      >
        {item.nome}
      </button>
      <Comportamento item={item} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Mais ações de ${item.nome}`}
            disabled={mudando}
            className="ml-auto opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
          >
            {mudando ? <LoaderCircle className="animate-spin" /> : <MoreHorizontal aria-hidden />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem variant="destructive" onSelect={desativar}>
            Desativar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

function LinhaInativa({ catalogo, item }: { catalogo: Catalogo; item: ItemDoCatalogo }) {
  const [estado, mudarSituacao, mudando] = useActionState(
    ACOES[catalogo].situacao,
    estadoInicialCatalogo,
  );

  useAvisos(estado);

  return (
    <li className="text-muted-foreground flex h-9 items-center gap-2 px-2">
      <span className="min-w-0 truncate">{item.nome}</span>
      <Comportamento item={item} />
      <form action={mudarSituacao} className="ml-auto">
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="ativo" value="true" />
        <Button type="submit" variant="ghost" size="sm" disabled={mudando}>
          {mudando ? <LoaderCircle className="animate-spin" /> : null}
          Reativar
        </Button>
      </form>
    </li>
  );
}

/**
 * A faixa de inclusao no pe da lista. Enter grava e o foco volta ao nome, para
 * cadastrar o proximo; Esc fecha. No tipo, o comportamento vem em quatro
 * opcoes com o que a escolhida faz — ele nao muda depois de criado.
 */
function NovoItem({ catalogo, aoFechar }: { catalogo: Catalogo; aoFechar: () => void }) {
  const { salvar, novo, exemplo } = ACOES[catalogo];
  const [estado, formAction, pendente] = useActionState(salvar, estadoInicialCatalogo);
  const [comportamento, setComportamento] = useState<EfetivoComportamento | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const comComportamento = catalogo === "tipos";

  useAvisos(estado, () => campo.current?.focus());

  const recusado = estado.status === "error" ? estado.valores : undefined;
  const erros = [...(estado.erros?.nome ?? []), ...(estado.erros?.comportamento ?? [])];

  return (
    <form
      action={formAction}
      onKeyDown={(tecla) => {
        if (tecla.key === "Escape") {
          tecla.preventDefault();
          aoFechar();
        }
      }}
      className="bg-muted/40 mt-2 space-y-3 rounded-md border p-3"
    >
      <div className="flex items-center gap-2">
        <Input
          key={`nome-${estado.versao ?? 0}`}
          ref={campo}
          name="nome"
          aria-label={novo}
          placeholder={exemplo}
          defaultValue={recusado?.nome ?? ""}
          aria-invalid={Boolean(estado.erros?.nome)}
          className="bg-background h-7 min-w-0 flex-1"
          autoComplete="off"
          autoFocus
          required
        />
        <Button type="submit" size="sm" disabled={pendente}>
          {pendente ? <LoaderCircle className="animate-spin" /> : null}
          Adicionar
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Fechar" onClick={aoFechar}>
          <X aria-hidden />
        </Button>
      </div>

      {comComportamento ? (
        <div className="space-y-2">
          <input type="hidden" name="comportamento" value={comportamento ?? ""} />
          <div role="radiogroup" aria-label="Comportamento" className="grid grid-cols-2 gap-1.5">
            {IDS_COMPORTAMENTOS.map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={comportamento === id}
                onClick={() => setComportamento(id)}
                className={cn(
                  "h-7 truncate rounded-md border px-2 text-sm whitespace-nowrap transition-colors",
                  comportamento === id
                    ? "border-primary bg-primary/10 text-foreground font-medium"
                    : "bg-background text-muted-foreground hover:text-foreground",
                )}
              >
                {COMPORTAMENTOS[id].rotulo}
              </button>
            ))}
          </div>
          <p className="text-xs">
            {comportamento ? (
              <span className="text-muted-foreground">
                {COMPORTAMENTOS[comportamento].descricao}.{" "}
              </span>
            ) : null}
            <span className="text-aviso">Não muda depois de criado.</span>
          </p>
        </div>
      ) : null}

      {erros.slice(0, 2).map((erro) => (
        <p key={erro} role="alert" className="text-destructive text-xs">
          {erro}
        </p>
      ))}
    </form>
  );
}
