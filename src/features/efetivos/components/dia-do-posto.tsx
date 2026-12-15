"use client";

import { ArrowRight, MoreHorizontal, Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { toast } from "sonner";

import { Confirmacao } from "@/components/confirmacao";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { excluirLancamento } from "@/features/efetivos/actions";
import { hrefDoDiaDoGrupo } from "@/features/efetivos/coleta/types";
import { CopiarD2 } from "@/features/efetivos/components/copiar-d2";
import { LancamentoEfetivo } from "@/features/efetivos/components/lancamento-efetivo";
import { hrefDoRelatorio } from "@/features/efetivos/revisao/types";
import {
  COR_DO_COMPORTAMENTO,
  estadoInicialLancamento,
  type DiaDoPosto,
  type ExcecaoDoLancamento,
  type LancamentoDoDia,
  type LancamentoState,
  type LocalDoPosto,
  type PostoDoLancamento,
  type TipoDoLancamento,
} from "@/features/efetivos/types";
import { nomeParaExibir } from "@/lib/nome";
import { cn } from "@/lib/utils";

/** A linha aberta: nenhuma, a pessoa nova no pe da tabela, ou um lancamento sendo corrigido. */
type Aberta = { modo: "novo" } | { modo: "corrigir"; id: string } | null;

/**
 * O posto escolhido, a direita da tela: o titulo e o resumo, o relatorio do
 * WhatsApp a confirmar em destaque, a tabela do dia e a linha recolhida de
 * "+ Lancar pessoa". Sem nenhum lancamento, o quadro vazio com a copia de D-2.
 */
export function DiaDoPostoNaTela({
  posto,
  data,
  hoje,
  dia,
  postos,
  locais,
  tipos,
}: {
  posto: PostoDoLancamento;
  data: string;
  hoje: string;
  dia: DiaDoPosto;
  postos: PostoDoLancamento[];
  locais: LocalDoPosto[];
  tipos: TipoDoLancamento[];
}) {
  const [aberta, setAberta] = useState<Aberta>(null);
  /** Remonta a linha nova a cada abertura: o rascunho anterior nao volta. */
  const [abertura, setAbertura] = useState(0);
  const { lancamentos } = dia;
  const pelaMensagem = lancamentos.filter((lancamento) => lancamento.viaWhatsApp).length;
  const pessoasLidas = dia.relatorios.reduce((soma, relatorio) => soma + relatorio.pessoas, 0);

  function abrir(proxima: Aberta) {
    setAbertura((atual) => atual + 1);
    setAberta(proxima);
  }

  const formulario = (inicial: LancamentoDoDia | null) => (
    <LancamentoEfetivo
      key={`${abertura}:${inicial?.id ?? "novo"}`}
      data={data}
      postoId={posto.id}
      postos={postos}
      locais={locais}
      tipos={tipos}
      inicial={inicial}
      aoFechar={() => setAberta(null)}
    />
  );

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-medium">
          <span className="font-mono">{posto.codigo}</span> · {nomeParaExibir(posto.nome)}
        </h2>
        {lancamentos.length > 0 ? (
          <p className="text-muted-foreground text-sm">
            {lancamentos.length} {lancamentos.length === 1 ? "pessoa" : "pessoas"}
            {pelaMensagem > 0 ? ` · ${pelaMensagem} pelo WhatsApp` : ""}
          </p>
        ) : null}
        {dia.grupoId ? (
          <Link
            href={hrefDoDiaDoGrupo(dia.grupoId, data, hoje)}
            className="text-muted-foreground hover:text-foreground ml-auto inline-flex items-center gap-1 text-sm"
          >
            Mensagens do grupo {data === hoje ? "hoje" : "no dia"}
            <ArrowRight aria-hidden className="size-3.5" />
          </Link>
        ) : null}
      </header>

      {dia.relatorios.length > 0 ? (
        <section className="border-primary/20 bg-primary/5 space-y-1 rounded-md border px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="text-sm font-medium">
              {dia.relatorios.length === 1
                ? "Relatório do WhatsApp a confirmar"
                : `${dia.relatorios.length} relatórios do WhatsApp a confirmar`}
            </h3>
            <Button asChild size="sm" className="ml-auto">
              <Link href={hrefDoRelatorio(dia.relatorios[0].id)}>Revisar →</Link>
            </Button>
          </div>
          <p className="text-muted-foreground text-sm">
            {pessoasLidas} {pessoasLidas === 1 ? "pessoa lida" : "pessoas lidas"}
            {dia.relatorios[0].remetente ? ` · de ${dia.relatorios[0].remetente}` : ""}
            {dia.relatorios[0].hora ? ` às ${dia.relatorios[0].hora}` : ""}
            {dia.relatorios.some((relatorio) => relatorio.alertas > 0) ? (
              <span className="text-aviso">
                {" "}
                · {dia.relatorios.reduce((soma, relatorio) => soma + relatorio.alertas, 0)} para
                conferir
              </span>
            ) : null}
          </p>
        </section>
      ) : null}

      {lancamentos.length === 0 && aberta?.modo !== "novo" ? (
        <section className="flex flex-col items-center gap-3 rounded-md border border-dashed px-6 py-10 text-center">
          <p className="text-sm font-medium">
            Nenhum lançamento neste posto {data === hoje ? "hoje" : "no dia"}
          </p>
          {dia.relatorios.length > 0 ? (
            <p className="text-muted-foreground text-sm">
              As pessoas lidas entram quando o relatório for confirmado.
            </p>
          ) : null}
          <div className="flex w-full flex-col items-center gap-2">
            {/* `key`: outro dia ou outro posto, outro rascunho. */}
            <CopiarD2
              key={`${data}|${posto.id}`}
              data={data}
              postoId={posto.id}
              aoConcluir={() => undefined}
            />
            <Button type="button" variant="ghost" size="sm" onClick={() => abrir({ modo: "novo" })}>
              <Plus aria-hidden />
              Lançar pessoa
            </Button>
          </div>
        </section>
      ) : (
        <section className="space-y-3">
          {lancamentos.length > 0 ? (
            <table className="w-full table-fixed text-sm">
              {/* Larguras fixas: abrir uma linha para correcao nao mexe nas colunas das outras. */}
              <colgroup>
                <col />
                <col className="w-28" />
                <col className="w-28" />
                <col className="w-60" />
                <col className="w-32" />
                <col className="w-10" />
              </colgroup>
              <thead>
                <tr className="text-muted-foreground border-b text-left text-xs">
                  <th className="pb-2 font-normal">Pessoa</th>
                  <th className="pb-2 font-normal">Local</th>
                  <th className="pb-2 font-normal">Horário</th>
                  <th className="pb-2 font-normal">Exceção</th>
                  <th className="pb-2 font-normal">Origem</th>
                  <th className="w-8 pb-2">
                    <span className="sr-only">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lancamentos.map((lancamento) =>
                  aberta?.modo === "corrigir" && aberta.id === lancamento.id ? (
                    <tr key={lancamento.id} className="border-b">
                      <td colSpan={6} className="py-2">
                        {formulario(lancamento)}
                      </td>
                    </tr>
                  ) : (
                    <LinhaDoDia
                      key={lancamento.id}
                      lancamento={lancamento}
                      conflitos={dia.conflitos[lancamento.id] ?? null}
                      aoCorrigir={() => abrir({ modo: "corrigir", id: lancamento.id })}
                    />
                  ),
                )}
              </tbody>
            </table>
          ) : null}

          {dia.faltasCobertas.length > 0 ? (
            <ul className="text-muted-foreground space-y-0.5 text-sm">
              {dia.faltasCobertas.map((falta) => (
                <li key={`${falta.nome}:${falta.cobertoPor}`}>
                  Faltou: {nomeParaExibir(falta.nome)}, coberta por{" "}
                  {nomeParaExibir(falta.cobertoPor)}.
                </li>
              ))}
            </ul>
          ) : null}

          {dia.relatorios.length > 0 && lancamentos.length > 0 ? (
            <p className="text-muted-foreground text-sm">
              Os demais entram quando o relatório for confirmado.
            </p>
          ) : null}

          {aberta?.modo === "novo" ? (
            formulario(null)
          ) : (
            <Button type="button" variant="ghost" size="sm" onClick={() => abrir({ modo: "novo" })}>
              <Plus aria-hidden />
              Lançar pessoa
            </Button>
          )}
        </section>
      )}
    </div>
  );
}

function LinhaDoDia({
  lancamento,
  conflitos,
  aoCorrigir,
}: {
  lancamento: LancamentoDoDia;
  conflitos: string[] | null;
  aoCorrigir: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const falta = lancamento.excecao?.comportamento === "falta_sem_cobertura";
  const [, excluir, excluindo] = useActionState(
    async (anterior: LancamentoState, formData: FormData) => {
      const resultado = await excluirLancamento(anterior, formData);

      if (resultado.status === "success") {
        toast.success(resultado.mensagem);
        setConfirmando(false);
      } else {
        toast.error(resultado.mensagem);
      }

      return resultado;
    },
    estadoInicialLancamento,
  );

  return (
    <tr
      onClick={aoCorrigir}
      className={cn(
        "group hover:bg-accent/40 cursor-pointer border-b align-top",
        conflitos && "bg-aviso/5",
      )}
    >
      <td
        className={cn("py-2 pr-3 pl-2", conflitos && "shadow-[inset_2px_0_0_var(--color-aviso)]")}
      >
        <span className={cn("font-medium", falta && "line-through decoration-1")}>
          {nomeParaExibir(lancamento.nome)}
        </span>
        {lancamento.freelancer ? (
          <span className="bg-muted ml-2 rounded-sm px-1.5 text-xs">Freelancer</span>
        ) : null}
        {conflitos ? (
          <p className="text-aviso mt-0.5 flex items-center gap-1 text-xs">
            <TriangleAlert aria-hidden className="size-3" />
            conflito com {conflitos.join(", ")}
          </p>
        ) : null}
      </td>
      <td className="py-2 pr-3">{lancamento.local}</td>
      <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
        {lancamento.entrada}–{lancamento.saida}
      </td>
      <td className="py-2 pr-3">
        <Excecao excecao={lancamento.excecao} />
      </td>
      <td className="text-muted-foreground py-2 pr-3 whitespace-nowrap">
        {lancamento.viaWhatsApp
          ? `WhatsApp${lancamento.viaWhatsApp.hora ? ` · ${lancamento.viaWhatsApp.hora}` : ""}`
          : "À mão"}
      </td>
      <td className="py-1.5" onClick={(evento) => evento.stopPropagation()}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Ações de ${nomeParaExibir(lancamento.nome)}`}
              className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
            >
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={aoCorrigir}>Corrigir</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirmando(true)}>
              Excluir…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Confirmacao
          aberta={confirmando}
          aoMudar={setConfirmando}
          pergunta={`Excluir o lançamento de ${nomeParaExibir(lancamento.nome)}?`}
          consequencia={`${lancamento.local}, ${lancamento.entrada}–${lancamento.saida}. O dia já marcado na grade não muda.`}
          verbo="Excluir"
          perigo
          pendente={excluindo}
          aoConfirmar={() => {
            const dados = new FormData();
            dados.set("id", lancamento.id);
            startTransition(() => excluir(dados));
          }}
        />
      </td>
    </tr>
  );
}

/** O tipo com o quadradinho de cor, e quem (ou de onde) ele envolve em cinza. */
function Excecao({ excecao }: { excecao: ExcecaoDoLancamento | null }) {
  if (!excecao) {
    return <span className="text-muted-foreground">—</span>;
  }

  const { comportamento, contraparte, postoOrigem } = excecao;
  const envolve =
    comportamento === "cobertura" && contraparte
      ? `cobrindo ${nomeParaExibir(contraparte.nome)}`
      : comportamento === "troca"
        ? [
            contraparte ? `com ${nomeParaExibir(contraparte.nome)}` : null,
            postoOrigem ? `de ${postoOrigem.codigo}` : null,
          ]
            .filter(Boolean)
            .join(" · ")
        : null;

  return (
    <span
      className="inline-flex flex-wrap items-center gap-x-1.5"
      title={excecao.observacao ?? undefined}
    >
      <span
        aria-hidden
        className={cn("size-2 shrink-0 rounded-[2px]", COR_DO_COMPORTAMENTO[comportamento])}
      />
      {excecao.tipo}
      {envolve ? <span className="text-muted-foreground">{envolve}</span> : null}
    </span>
  );
}
