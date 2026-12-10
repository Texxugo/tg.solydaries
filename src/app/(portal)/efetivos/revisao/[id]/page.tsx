import type { Metadata } from "next";
import { ArrowLeft, ArrowRight, CalendarCheck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { exigirAcesso } from "@/features/auth/queries";
import { formatarData } from "@/features/competencias/periodo";
import { STATUS_DO_RELATORIO } from "@/features/efetivos/extracao/types";
import { FormularioDeRevisao } from "@/features/efetivos/revisao/components/formulario-de-revisao";
import { PainelDaMensagem } from "@/features/efetivos/revisao/components/painel-da-mensagem";
import { RelatorioRevisado } from "@/features/efetivos/revisao/components/relatorio-revisado";
import { ReabrirRelatorio } from "@/features/efetivos/revisao/components/reabrir-relatorio";
import { obterRelatorioParaRevisar } from "@/features/efetivos/revisao/queries";
import { ROTA_REVISAO, hrefDaFila, hrefDoRelatorio } from "@/features/efetivos/revisao/types";
import { AREA_EFETIVOS, ROTA_EFETIVOS } from "@/features/efetivos/types";

export const metadata: Metadata = {
  title: "Revisar relatorio",
  description: "Um relatorio lido do WhatsApp, ao lado da mensagem de onde saiu.",
};

export default async function RevisarRelatorioPage({
  params,
}: PageProps<"/efetivos/revisao/[id]">) {
  await exigirAcesso(AREA_EFETIVOS);

  const id = z.uuid().safeParse((await params).id);

  if (!id.success) {
    notFound();
  }

  const lido = await obterRelatorioParaRevisar(id.data);

  if (!lido) {
    notFound();
  }

  const { relatorio, opcoes } = lido;
  const voltar =
    relatorio.status === "a_confirmar" || relatorio.status === "substituido"
      ? ROTA_REVISAO
      : hrefDaFila({ status: relatorio.status });

  return (
    // `pb-24`: o botao fixo da ajuda nao cobre o Confirmar no fim da pagina.
    <div className="mx-auto w-full max-w-7xl space-y-6 px-6 pt-10 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={voltar}>
            <ArrowLeft aria-hidden />
            Voltar para a fila
          </Link>
        </Button>
        {relatorio.proximoId ? (
          <Button asChild variant="ghost" size="sm">
            <Link href={hrefDoRelatorio(relatorio.proximoId)}>
              Pular para o proximo
              <ArrowRight aria-hidden />
            </Link>
          </Button>
        ) : null}
      </div>

      <header className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">
          Efetivo de {formatarData(relatorio.data)}
        </h1>
        <Badge variant={relatorio.status === "a_confirmar" ? "default" : "secondary"}>
          {STATUS_DO_RELATORIO[relatorio.status]}
        </Badge>
      </header>

      {relatorio.status === "confirmado" ? (
        <Alert>
          <CalendarCheck aria-hidden />
          <AlertDescription className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span>
              {relatorio.lancados.length}{" "}
              {relatorio.lancados.length === 1 ? "lancamento" : "lancamentos"} deste relatorio
              {relatorio.revisao
                ? `, confirmado por ${relatorio.revisao.nome ?? "—"} em ${relatorio.revisao.em}`
                : ""}
              . Correcoes agora sao feitas no lancamento do dia.
            </span>
            {relatorio.postoId ? (
              <Button asChild variant="outline" size="sm">
                <Link href={`${ROTA_EFETIVOS}?data=${relatorio.data}&posto=${relatorio.postoId}`}>
                  Abrir o dia
                </Link>
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {relatorio.status === "descartado" ? (
        <Alert>
          <AlertDescription className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span>
              Descartado
              {relatorio.revisao
                ? ` por ${relatorio.revisao.nome ?? "—"} em ${relatorio.revisao.em}`
                : ""}
              . Nada foi lancado.
            </span>
            <ReabrirRelatorio relatorioId={relatorio.id} />
          </AlertDescription>
        </Alert>
      ) : null}

      {relatorio.status === "substituido" ? (
        <Alert>
          <AlertDescription>
            Uma leitura mais nova do mesmo dia substituiu este relatorio (a mensagem foi editada ou
            chegou outra). Ele fica so para consulta.
          </AlertDescription>
        </Alert>
      ) : null}

      {relatorio.jaConfirmadoAntes && relatorio.status === "a_confirmar" ? (
        <Alert>
          <AlertDescription>
            Esta mesma mensagem ja teve um relatorio confirmado
            {relatorio.jaConfirmadoAntes.em ? ` em ${relatorio.jaConfirmadoAntes.em}` : ""} — a
            leitura e de novo porque ela foi editada.{" "}
            <Link
              href={hrefDoRelatorio(relatorio.jaConfirmadoAntes.id)}
              className="underline underline-offset-4"
            >
              Ver o confirmado
            </Link>
            . Quem ja esta lancado vem desmarcado.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-6">
          <PainelDaMensagem relatorio={relatorio} />
        </aside>

        {/* A `key` remonta o formulario ao seguir para o proximo relatorio: o
            estado das linhas e de um relatorio so. Revisado, nao ha o que
            editar: a tela mostra o que foi lido e o que foi lancado. */}
        {relatorio.status === "a_confirmar" ? (
          <FormularioDeRevisao key={relatorio.id} relatorio={relatorio} opcoes={opcoes} />
        ) : (
          <RelatorioRevisado relatorio={relatorio} />
        )}
      </div>
    </div>
  );
}
