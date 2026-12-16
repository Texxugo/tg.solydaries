"use client";

import { CalendarClock, LoaderCircle, SearchX, UserRoundPlus, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { ChipSituacao } from "@/components/chip-situacao";
import { EstadoVazio } from "@/components/estado-vazio";
import { CABECALHO_FIXO, ROLAGEM_DA_TABELA } from "@/components/lista/faixa-da-lista";
import { LinhaClicavel } from "@/components/lista/linha-clicavel";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CampoEscala } from "@/features/escalas/components/campo-escala";
import { ehDiaTrabalhado } from "@/features/escalas/jornada";
import type { EscalaParaAtribuicao } from "@/features/escalas/types";
import { atribuirEscala } from "@/features/funcionarios/actions";
import { seloDoFuncionario } from "@/features/funcionarios/selo";
import { estaTrabalhando } from "@/features/funcionarios/situacoes";
import {
  estadoInicialAtribuirEscala,
  ROTA_FUNCIONARIOS,
  type FuncionarioResumo,
} from "@/features/funcionarios/types";
import { nomeParaExibir } from "@/lib/nome";

/**
 * A lista de funcionarios: uma linha por pessoa, e a linha e o clique. As
 * caixas ficam na linha; marcar alguem faz surgir o rodape da atribuicao em
 * lote, que e o unico lugar em que ela aparece.
 *
 * A selecao vale para a pagina que esta na tela: quem a monta remonta a lista
 * (`key`) quando os filtros ou a pagina mudam, e a selecao recomeca.
 */
export function ListaFuncionarios({
  funcionarios,
  escalas,
  hoje,
  filtrada,
  hrefLimpar,
}: {
  funcionarios: FuncionarioResumo[];
  escalas: readonly EscalaParaAtribuicao[];
  /** `YYYY-MM-DD`, do servidor: no cliente a virada do dia faria a hidratacao divergir. */
  hoje: string;
  filtrada: boolean;
  hrefLimpar: string;
}) {
  const [marcados, setMarcados] = useState<ReadonlySet<string>>(new Set());
  const [atribuindo, setAtribuindo] = useState(false);

  if (funcionarios.length === 0) {
    return filtrada ? (
      <EstadoVazio
        icone={SearchX}
        titulo="Ninguém neste recorte"
        motivo="Nenhum funcionário atende aos filtros."
        acao={
          <Link href={hrefLimpar} className="text-primary hover:underline">
            Limpar filtros
          </Link>
        }
      />
    ) : (
      <EstadoVazio
        icone={UserRoundPlus}
        titulo="Nenhum funcionário cadastrado"
        motivo="A importação do relatório da folha cadastra todo mundo de uma vez (⋯ na barra)."
        acao={
          <Link href={`${ROTA_FUNCIONARIOS}/novo`} className="text-primary hover:underline">
            Novo funcionário
          </Link>
        }
      />
    );
  }

  const todos = funcionarios.every((funcionario) => marcados.has(funcionario.id));
  const algum = marcados.size > 0;

  function alternar(id: string, marcar: boolean) {
    setMarcados((atuais) => {
      const proximos = new Set(atuais);

      if (marcar) {
        proximos.add(id);
      } else {
        proximos.delete(id);
      }

      return proximos;
    });
  }

  const selecionados = funcionarios.filter((funcionario) => marcados.has(funcionario.id));

  return (
    <>
      <Table containerClassName={ROLAGEM_DA_TABELA}>
        <TableHeader className={CABECALHO_FIXO}>
          <TableRow>
            <TableHead className="w-9 pr-0 pl-3">
              <Checkbox
                checked={todos ? true : algum ? "indeterminate" : false}
                onCheckedChange={(valor) =>
                  setMarcados(
                    valor === true
                      ? new Set(funcionarios.map((funcionario) => funcionario.id))
                      : new Set(),
                  )
                }
                aria-label="Marcar todos desta página"
              />
            </TableHead>
            <TableHead>Nome</TableHead>
            <TableHead className="w-24">Matrícula</TableHead>
            <TableHead>Empresa</TableHead>
            <TableHead>Cargo</TableHead>
            <TableHead>Escala</TableHead>
            <TableHead className="w-28">Hoje</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {funcionarios.map((funcionario) => {
            const selo = seloDoFuncionario(funcionario);

            return (
              <LinhaClicavel
                key={funcionario.id}
                href={`${ROTA_FUNCIONARIOS}/${funcionario.id}`}
                marcada={marcados.has(funcionario.id)}
              >
                <TableCell className="pr-0 pl-3">
                  <Checkbox
                    checked={marcados.has(funcionario.id)}
                    onCheckedChange={(valor) => alternar(funcionario.id, valor === true)}
                    aria-label={`Marcar ${nomeParaExibir(funcionario.nome)}`}
                  />
                </TableCell>
                <TableCell>
                  <span className="flex items-center gap-2">
                    <span className="truncate font-medium">{nomeParaExibir(funcionario.nome)}</span>
                    {selo ? (
                      <ChipSituacao tom={funcionario.ativo ? "aviso" : "neutro"}>
                        {selo}
                      </ChipSituacao>
                    ) : null}
                  </span>
                </TableCell>
                <TableCell className="text-muted-foreground tabular-nums">
                  {funcionario.matricula}
                </TableCell>
                <TableCell className="text-muted-foreground max-w-56 truncate">
                  {nomeParaExibir(funcionario.empresaNome)}
                </TableCell>
                <TableCell className="text-muted-foreground max-w-48 truncate">
                  {funcionario.cargo ? nomeParaExibir(funcionario.cargo) : "—"}
                </TableCell>
                <TableCell>
                  {funcionario.escala ? (
                    funcionario.escala.escalaNome
                  ) : (
                    <span className="text-aviso">Sem escala</span>
                  )}
                </TableCell>
                <TableCell>
                  <Hoje funcionario={funcionario} hoje={hoje} />
                </TableCell>
              </LinhaClicavel>
            );
          })}
        </TableBody>
      </Table>

      {algum ? (
        <div className="bg-muted/60 flex h-11 shrink-0 items-center gap-3 border-t px-3">
          <span className="font-medium tabular-nums">
            {marcados.size} {marcados.size === 1 ? "selecionado" : "selecionados"}
          </span>
          <Button size="sm" onClick={() => setAtribuindo(true)}>
            <CalendarClock aria-hidden />
            Atribuir escala…
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground ml-auto"
            onClick={() => setMarcados(new Set())}
          >
            <X aria-hidden />
            Limpar seleção
          </Button>
        </div>
      ) : null}

      <AtribuirEscalaEmLote
        aberta={atribuindo}
        aoMudar={setAtribuindo}
        selecionados={selecionados}
        escalas={escalas}
        aoConcluir={() => {
          setAtribuindo(false);
          setMarcados(new Set());
        }}
      />
    </>
  );
}

/** A bolinha de hoje: o que a escala diz deste dia, quando ha o que dizer. */
function Hoje({ funcionario, hoje }: { funcionario: FuncionarioResumo; hoje: string }) {
  if (
    !funcionario.escala ||
    !funcionario.ativo ||
    funcionario.afastamentoHoje ||
    !estaTrabalhando(funcionario.situacao)
  ) {
    return <span className="text-muted-foreground">—</span>;
  }

  return ehDiaTrabalhado(hoje, funcionario.escala.inicioCiclo, funcionario.escala) ? (
    <ChipSituacao tom="ok">Trabalha</ChipSituacao>
  ) : (
    <ChipSituacao tom="neutro">Folga</ChipSituacao>
  );
}

/**
 * O modal da atribuicao em lote: escala e inicio do ciclo para os marcados.
 * `atribuirEscala()` ja substitui a escala de quem tinha — o modal diz quantos
 * sao, antes de confirmar.
 */
function AtribuirEscalaEmLote({
  aberta,
  aoMudar,
  selecionados,
  escalas,
  aoConcluir,
}: {
  aberta: boolean;
  aoMudar: (aberta: boolean) => void;
  selecionados: FuncionarioResumo[];
  escalas: readonly EscalaParaAtribuicao[];
  aoConcluir: () => void;
}) {
  const [estado, formAction, pendente] = useActionState(
    atribuirEscala,
    estadoInicialAtribuirEscala,
  );

  // Sucesso fecha o modal e limpa a selecao — estado do pai, entao no efeito,
  // e nao no render deste.
  useEffect(() => {
    if (estado.status === "success") {
      toast.success(estado.mensagem);
      aoConcluir();
    }
    // `aoConcluir` muda a cada render do pai; o que dispara e a resposta nova.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  const comEscala = selecionados.filter((funcionario) => funcionario.escala).length;

  return (
    <Dialog open={aberta} onOpenChange={(proxima) => (pendente ? null : aoMudar(proxima))}>
      <DialogContent className="sm:max-w-md">
        <form action={formAction} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>
              Atribuir escala a {selecionados.length}{" "}
              {selecionados.length === 1 ? "pessoa" : "pessoas"}
            </DialogTitle>
            {comEscala > 0 ? (
              <DialogDescription>
                {comEscala === selecionados.length
                  ? selecionados.length === 1
                    ? "Ela já tem escala e passa a seguir esta."
                    : "Todas já têm escala e passam a seguir esta."
                  : `${comEscala} já ${comEscala === 1 ? "tem" : "têm"} escala e ${comEscala === 1 ? "passa" : "passam"} a seguir esta.`}
              </DialogDescription>
            ) : null}
          </DialogHeader>

          {selecionados.map((funcionario) => (
            <input key={funcionario.id} type="hidden" name="funcionarios" value={funcionario.id} />
          ))}

          <CampoEscala
            escalas={escalas}
            id="lote-escala"
            name="escalaId"
            rotuloVazio="Selecione a escala"
          />

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lote-inicio">Início do ciclo</Label>
            <Input id="lote-inicio" name="inicioCiclo" type="date" className="w-44" required />
            <p className="text-muted-foreground text-xs">
              O primeiro dia trabalhado da turma. Quem faz a outra turma de um 12x36 começa no dia
              seguinte.
            </p>
          </div>

          {estado.status === "error" ? (
            <p role="alert" className="text-destructive text-sm">
              {estado.mensagem}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => aoMudar(false)}
              disabled={pendente}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={pendente}>
              {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
              Atribuir escala
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
