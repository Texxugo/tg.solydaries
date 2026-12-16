import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { exigirAcesso } from "@/features/auth/queries";
import { diaDaSemana, formatarData, hojeNoPortal } from "@/features/competencias/periodo";
import { BarraDaRevisao } from "@/features/efetivos/revisao/components/barra-da-revisao";
import { FormularioDeRevisao } from "@/features/efetivos/revisao/components/formulario-de-revisao";
import { PainelDaMensagem } from "@/features/efetivos/revisao/components/painel-da-mensagem";
import { ReabrirRelatorio } from "@/features/efetivos/revisao/components/reabrir-relatorio";
import { RelatorioRevisado } from "@/features/efetivos/revisao/components/relatorio-revisado";
import { obterRelatorioParaRevisar } from "@/features/efetivos/revisao/queries";
import { hrefDoRelatorio } from "@/features/efetivos/revisao/types";
import { AREA_EFETIVOS, ROTA_EFETIVOS } from "@/features/efetivos/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Revisar relatório",
  description: "Um relatório lido do WhatsApp, ao lado da mensagem de onde saiu.",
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
  const posto = opcoes.postos.find((item) => item.id === relatorio.postoId);
  const titulo = [
    posto?.codigo ?? (relatorio.postoTexto ? `"${relatorio.postoTexto}"` : "Sem posto"),
    `${diaDaSemana(relatorio.data)} ${formatarData(relatorio.data).slice(0, 5)}`,
  ].join(" · ");
  const lancados = relatorio.lancados.length;

  return (
    <div className="mx-auto flex w-full max-w-[1320px] items-start gap-8 px-6 pt-8">
      <BarraDaRevisao relatorio={relatorio} titulo={titulo} />

      <aside className="sticky top-8 w-[340px] shrink-0">
        <PainelDaMensagem relatorio={relatorio} hoje={hojeNoPortal()} />
      </aside>

      <div className="min-w-0 flex-1 space-y-5 pb-8">
        {relatorio.status === "confirmado" ? (
          <Faixa tom="ok">
            <span>
              {lancados} {lancados === 1 ? "lançamento" : "lançamentos"} deste relatório
              {relatorio.revisao
                ? `, confirmado por ${relatorio.revisao.nome ?? "—"} em ${relatorio.revisao.em}`
                : ""}
              . Correções agora são feitas no dia.
            </span>
            {relatorio.postoId ? (
              <Button asChild variant="outline" size="sm" className="ml-auto">
                <Link href={`${ROTA_EFETIVOS}?data=${relatorio.data}&posto=${relatorio.postoId}`}>
                  Abrir o dia
                </Link>
              </Button>
            ) : null}
          </Faixa>
        ) : null}

        {relatorio.status === "descartado" ? (
          <Faixa>
            <span>
              Descartado
              {relatorio.revisao
                ? ` por ${relatorio.revisao.nome ?? "—"} em ${relatorio.revisao.em}`
                : ""}
              . Nada foi lançado.
            </span>
            <span className="ml-auto">
              <ReabrirRelatorio relatorioId={relatorio.id} />
            </span>
          </Faixa>
        ) : null}

        {relatorio.status === "substituido" ? (
          <Faixa>
            Uma leitura mais nova do mesmo dia substituiu este relatório (a mensagem foi editada ou
            chegou outra). Ele fica só para consulta.
          </Faixa>
        ) : null}

        {relatorio.jaConfirmadoAntes && relatorio.status === "a_confirmar" ? (
          <Faixa tom="destaque">
            <span>
              Esta mensagem já teve um relatório confirmado
              {relatorio.jaConfirmadoAntes.em ? ` em ${relatorio.jaConfirmadoAntes.em}` : ""}: a
              leitura é nova porque ela foi editada. Quem já está lançado vem desmarcado.
            </span>
            <Link
              href={hrefDoRelatorio(relatorio.jaConfirmadoAntes.id)}
              className="ml-auto underline-offset-4 hover:underline"
            >
              Ver o confirmado
            </Link>
          </Faixa>
        ) : null}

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

function Faixa({ tom, children }: { tom?: "ok" | "destaque"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 text-sm",
        tom === "ok" && "border-ok/30 bg-ok/10",
        tom === "destaque" && "border-primary/20 bg-primary/5",
        !tom && "bg-muted/40",
      )}
    >
      {children}
    </div>
  );
}
