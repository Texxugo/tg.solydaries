"use client";

import { Check, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import type { EmpresaResumo } from "@/features/funcionarios/types";
import { formatarTelefone } from "@/features/funcionarios/telefone";
import { atualizarPosto, definirResponsavel } from "@/features/postos/actions";
import { buscarFuncionarios } from "@/features/postos/busca";
import {
  estadoInicialAtualizarPosto,
  estadoInicialGrupo,
  type GrupoDeContato,
  type PostoResumo,
} from "@/features/postos/types";
import { CampoPessoa } from "@/features/preenchimento/components/campo-pessoa";
import { nomeParaExibir } from "@/lib/nome";

/**
 * O bloco "Dados e responsavel" ao lado das funcoes: codigo, nome, empresa e
 * quem responde pelo grupo de contato. Grava a cada alteracao, sem botao —
 * codigo e nome ao sair do campo (ou Enter), empresa e responsavel ao escolher.
 * Sao duas actions (`atualizarPosto()` e `definirResponsavel()`), porque o
 * responsavel tem as proprias travas (ninguem do proprio grupo, so ativo).
 */
export function DadosEResponsavel({
  posto,
  empresas,
  responsavel,
}: {
  posto: PostoResumo;
  empresas: readonly EmpresaResumo[];
  responsavel: GrupoDeContato["responsavel"];
}) {
  const [codigo, setCodigo] = useState(posto.codigo);
  const [nome, setNome] = useState(posto.nome);
  const [empresaId, setEmpresaId] = useState(posto.empresaId ?? "");
  const [escolha, setEscolha] = useState<{ valor: string; nome: string | null }>({
    valor: responsavel ? `f:${responsavel.id}` : "",
    nome: responsavel ? nomeParaExibir(responsavel.nome) : null,
  });
  const [salvo, setSalvo] = useState<string | null>(null);

  const [dados, gravarDados, gravandoDados] = useActionState(
    atualizarPosto,
    estadoInicialAtualizarPosto,
  );
  const [doResponsavel, gravarResponsavel, gravandoResponsavel] = useActionState(
    definirResponsavel,
    estadoInicialGrupo,
  );

  // A confirmacao fica ao lado do titulo; a recusa vira aviso no canto.
  const [vistos, setVistos] = useState({ dados, doResponsavel });

  if (vistos.dados !== dados || vistos.doResponsavel !== doResponsavel) {
    const mudou = vistos.dados !== dados ? dados : doResponsavel;
    setVistos({ dados, doResponsavel });
    setSalvo(mudou.status === "success" ? (mudou.mensagem ?? null) : null);

    // A recusa do responsavel devolve o campo ao que esta gravado.
    if (mudou === doResponsavel && doResponsavel.status === "error") {
      setEscolha({
        valor: responsavel ? `f:${responsavel.id}` : "",
        nome: responsavel ? nomeParaExibir(responsavel.nome) : null,
      });
    }
  }

  useEffect(() => {
    if (dados.status === "error" && !dados.erros) {
      toast.error(dados.mensagem);
    }

    if (doResponsavel.status === "error") {
      toast.error(doResponsavel.mensagem);
    }
  }, [dados, doResponsavel]);

  function salvarDados(proximo: { codigo: string; nome: string; empresaId: string }) {
    const igual =
      proximo.codigo.trim().toUpperCase() === posto.codigo &&
      proximo.nome.trim() === posto.nome &&
      proximo.empresaId === (posto.empresaId ?? "");

    if (igual) {
      return;
    }

    const formulario = new FormData();
    formulario.set("postoId", posto.id);
    formulario.set("codigo", proximo.codigo);
    formulario.set("nome", proximo.nome);
    formulario.set("empresaId", proximo.empresaId);
    startTransition(() => gravarDados(formulario));
  }

  function salvarResponsavel(proxima: { valor: string; nome: string | null }) {
    setEscolha(proxima);

    if (proxima.valor === (responsavel ? `f:${responsavel.id}` : "")) {
      return;
    }

    const formulario = new FormData();
    formulario.set("postoId", posto.id);
    formulario.set("responsavel", proxima.valor);
    startTransition(() => gravarResponsavel(formulario));
  }

  /** Enter num campo de texto grava sem esperar sair dele. */
  function aoTeclar(evento: React.KeyboardEvent<HTMLInputElement>) {
    if (evento.key === "Enter") {
      evento.preventDefault();
      evento.currentTarget.blur();
    }
  }

  const erro = (campo: "codigo" | "nome" | "empresaId") => dados.erros?.[campo]?.[0];
  const gravando = gravandoDados || gravandoResponsavel;

  return (
    <aside className="bg-muted/40 sticky top-6 flex w-72 shrink-0 flex-col gap-4 rounded-lg border p-4 shadow-xs">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Dados e responsável</h2>
        {gravando ? (
          <span className="text-muted-foreground flex items-center gap-1 text-xs">
            <LoaderCircle className="size-3 animate-spin" aria-hidden />
            Salvando
          </span>
        ) : salvo ? (
          <span className="text-ok flex items-center gap-1 text-xs" role="status">
            <Check className="size-3" aria-hidden />
            {salvo}
          </span>
        ) : (
          <span className="text-muted-foreground text-xs">Salva ao alterar</span>
        )}
      </div>

      <div className="grid grid-cols-[96px_1fr] gap-3">
        <Campo rotulo="Código" id="posto-codigo" erro={erro("codigo")}>
          <Input
            id="posto-codigo"
            value={codigo}
            onChange={(evento) => setCodigo(evento.target.value)}
            onBlur={() => salvarDados({ codigo, nome, empresaId })}
            onKeyDown={aoTeclar}
            className="font-mono uppercase"
            aria-invalid={Boolean(erro("codigo"))}
          />
        </Campo>
        <Campo rotulo="Nome" id="posto-nome" erro={erro("nome")}>
          <Input
            id="posto-nome"
            value={nome}
            onChange={(evento) => setNome(evento.target.value)}
            onBlur={() => salvarDados({ codigo, nome, empresaId })}
            onKeyDown={aoTeclar}
            aria-invalid={Boolean(erro("nome"))}
          />
        </Campo>
      </div>

      <Campo rotulo="Empresa" id="posto-empresa" erro={erro("empresaId")}>
        <NativeSelect
          id="posto-empresa"
          value={empresaId}
          onChange={(evento) => {
            setEmpresaId(evento.target.value);
            salvarDados({ codigo, nome, empresaId: evento.target.value });
          }}
          aria-invalid={Boolean(erro("empresaId"))}
        >
          <option value="">Sem empresa</option>
          {empresas.map((empresa) => (
            <option key={empresa.id} value={empresa.id}>
              {nomeParaExibir(empresa.nome)}
              {empresa.ativa ? "" : " (inativa)"}
            </option>
          ))}
        </NativeSelect>
      </Campo>

      <div className="flex flex-col gap-1.5 border-t pt-4">
        <Label htmlFor="posto-responsavel">Responsável</Label>
        <CampoPessoa
          id="posto-responsavel"
          name="responsavel-do-posto"
          valor={escolha.valor}
          nome={escolha.nome}
          aoEscolher={salvarResponsavel}
          buscar={buscarFuncionarios}
          rotuloDaBusca="Buscar o responsável"
          textoVazio="Sem responsável"
          textoLimpar="Tirar o responsável"
        />
        <p className="text-muted-foreground text-xs">
          Recebe as ocorrências de ponto de quem está no grupo.
        </p>
        {responsavel && escolha.valor === `f:${responsavel.id}` ? (
          <SituacaoDoResponsavel responsavel={responsavel} />
        ) : null}
      </div>
    </aside>
  );
}

/**
 * O que decide se a mensagem sai: telefone e cadastro ativo. Sem um dos dois o
 * envio do grupo inteiro para — e nao volta ao colaborador.
 */
function SituacaoDoResponsavel({
  responsavel,
}: {
  responsavel: NonNullable<GrupoDeContato["responsavel"]>;
}) {
  if (!responsavel.ativo || !responsavel.telefone) {
    return (
      <p className="text-aviso text-xs">
        {!responsavel.ativo ? "Desativado" : "Sem telefone"} — as mensagens do grupo ficam paradas.{" "}
        <Link href={`/funcionarios/${responsavel.id}`} className="underline">
          Abrir a ficha
        </Link>
      </p>
    );
  }

  return (
    <p className="bg-background rounded-md border px-2.5 py-1.5 text-xs tabular-nums">
      <span className="text-muted-foreground">WhatsApp </span>
      {formatarTelefone(responsavel.telefone)}
    </p>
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
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {erro ? <p className="text-destructive text-xs">{erro}</p> : null}
    </div>
  );
}
