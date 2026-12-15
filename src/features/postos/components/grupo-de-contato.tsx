"use client";

import { LoaderCircle, X } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useEffect } from "react";
import { toast } from "sonner";

import { ChipSituacao } from "@/components/chip-situacao";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatarTelefone } from "@/features/funcionarios/telefone";
import { incluirNoGrupo, retirarDoGrupo, trazerDaGrade } from "@/features/postos/actions";
import { buscarFuncionarios } from "@/features/postos/busca";
import {
  estadoInicialGrupo,
  type GrupoDeContato,
  type GrupoState,
  type MembroDoGrupo,
} from "@/features/postos/types";
import { CampoPessoa } from "@/features/preenchimento/components/campo-pessoa";
import { nomeParaExibir } from "@/lib/nome";

/** Toast da resposta. Cada gesto do grupo tem o proprio estado, e todos avisam igual. */
function useAviso(estado: GrupoState) {
  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
    } else if (estado.status === "error") {
      toast.error(estado.mensagem);
    }
  }, [estado]);
}

/**
 * O grupo de contato, na coluna principal da ficha: quem esta nele tem a
 * correcao de ponto enviada ao responsavel do posto, e nao a si mesmo.
 *
 * Incluir e um gesto so — escolher a pessoa na busca ja inclui. Tirar e o × da
 * linha, sem confirmacao: incluir de novo desfaz.
 */
export function GrupoDeContatoDoPosto({
  postoId,
  grupo,
}: {
  postoId: string;
  grupo: GrupoDeContato;
}) {
  const [inclusao, incluir, incluindo] = useActionState(incluirNoGrupo, estadoInicialGrupo);
  const [daGrade, trazer, trazendo] = useActionState(trazerDaGrade, estadoInicialGrupo);

  useAviso(inclusao);
  useAviso(daGrade);

  function enviar(acao: (dados: FormData) => void, campos: Record<string, string>) {
    const dados = new FormData();
    dados.set("postoId", postoId);

    for (const [campo, valor] of Object.entries(campos)) {
      dados.set(campo, valor);
    }

    startTransition(() => acao(dados));
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold">Grupo de contato</h2>
        <span className="text-muted-foreground tabular-nums">{grupo.membros.length}</span>
        <div className="ml-auto flex items-center gap-2">
          <div className="w-56">
            <CampoPessoa
              // Volta ao vazio depois de cada inclusao: a escolha so dispara o envio.
              key={inclusao.chave ?? "inicial"}
              id="incluir-no-grupo"
              name="pessoa-do-grupo"
              valor=""
              nome={null}
              aoEscolher={({ valor }) => (valor ? enviar(incluir, { pessoa: valor }) : null)}
              buscar={buscarFuncionarios}
              rotuloDaBusca="Buscar o colaborador"
              textoVazio={incluindo ? "Incluindo…" : "Incluir colaborador…"}
              textoLimpar="Limpar"
            />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={trazendo}
            onClick={() => enviar(trazer, {})}
          >
            {trazendo ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
            Trazer quem está na grade
          </Button>
        </div>
      </div>

      {grupo.membros.length > 0 && !grupo.responsavel ? (
        <p className="text-aviso text-xs">
          Sem responsável no posto, cada pessoa do grupo recebe a própria mensagem.
        </p>
      ) : null}

      {grupo.membros.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed px-3 py-4 text-center">
          Ninguém no grupo. Quem entra aqui tem a correção de ponto enviada ao responsável.
        </p>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Cargo</TableHead>
                <TableHead>WhatsApp</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Tirar do grupo</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {grupo.membros.map((membro) => (
                <LinhaDoMembro key={membro.funcionarioId} postoId={postoId} membro={membro} />
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

function LinhaDoMembro({ postoId, membro }: { postoId: string; membro: MembroDoGrupo }) {
  const [estado, retirar, retirando] = useActionState(retirarDoGrupo, estadoInicialGrupo);

  useAviso(estado);

  const nome = nomeParaExibir(membro.nome);

  return (
    <TableRow>
      <TableCell>
        <span className="flex items-center gap-2">
          <Link href={`/funcionarios/${membro.funcionarioId}`} className="hover:underline">
            {nome}
          </Link>
          {membro.ativo ? null : <ChipSituacao tom="neutro">Inativo</ChipSituacao>}
        </span>
      </TableCell>
      <TableCell className="text-muted-foreground">
        {membro.cargo ? nomeParaExibir(membro.cargo) : "—"}
      </TableCell>
      <TableCell className="tabular-nums">
        {membro.telefone ? (
          formatarTelefone(membro.telefone)
        ) : (
          <span className="text-aviso">sem telefone</span>
        )}
      </TableCell>
      <TableCell>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Tirar ${nome} do grupo`}
          title="Tirar do grupo"
          disabled={retirando}
          onClick={() => {
            const dados = new FormData();
            dados.set("postoId", postoId);
            dados.set("funcionarioId", membro.funcionarioId);
            startTransition(() => retirar(dados));
          }}
        >
          {retirando ? <LoaderCircle className="animate-spin" aria-hidden /> : <X aria-hidden />}
        </Button>
      </TableCell>
    </TableRow>
  );
}
