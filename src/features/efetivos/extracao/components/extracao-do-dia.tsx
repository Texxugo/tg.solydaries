import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { ChipSituacao, type TomDaSituacao } from "@/components/chip-situacao";
import { LEITURAS, type EstadoDaLeitura } from "@/features/efetivos/coleta/types";
import { hrefDoRelatorio } from "@/features/efetivos/revisao/types";
import type { RelatorioEfetivoStatus } from "@/db/schema";

import { STATUS_DA_EXTRACAO, STATUS_DO_RELATORIO, type ExtracaoNaTela } from "../types";

import { ExtrairAgora } from "./extrair-agora";

const TOM_DO_RELATORIO: Record<RelatorioEfetivoStatus, TomDaSituacao> = {
  a_confirmar: "aviso",
  confirmado: "ok",
  descartado: "neutro",
  substituido: "neutro",
};

/**
 * O lado direito da tela do grupo: em que pe esta a leitura do dia e os
 * relatorios que ela gerou, com o caminho para a revisao. As mensagens (a
 * esquerda) e isto sao o mesmo dia visto de dois lados — a extracao le o dia
 * inteiro do grupo.
 *
 * Vale a leitura mais recente; as anteriores foram substituidas por mensagens
 * que chegaram depois, e ficam recolhidas embaixo.
 */
export function ExtracaoDoDia({
  grupoId,
  dia,
  leitura,
  prontoAs,
  extracoes,
  ligada,
}: {
  grupoId: string;
  dia: string;
  leitura: EstadoDaLeitura;
  prontoAs: string | null;
  extracoes: ExtracaoNaTela[];
  ligada: boolean;
}) {
  const [atual, ...anteriores] = extracoes;

  return (
    <aside className="bg-muted/40 sticky top-6 w-80 shrink-0 space-y-4 rounded-lg border p-4 shadow-xs">
      <header className="flex items-center justify-between gap-2">
        <h2 className="font-medium">Extração do dia</h2>
        <ChipSituacao tom={LEITURAS[leitura].tom}>{LEITURAS[leitura].rotulo}</ChipSituacao>
      </header>

      <Situacao
        leitura={leitura}
        prontoAs={prontoAs}
        atual={atual}
        ligada={ligada}
        grupoId={grupoId}
        dia={dia}
      />

      {atual && atual.relatorios.length > 0 ? (
        <ul className="space-y-2">
          {atual.relatorios.map((relatorio) => (
            <li key={relatorio.id} className="bg-background space-y-1 rounded-md border p-3">
              <div className="flex items-start justify-between gap-2">
                <span className={relatorio.postoCasado ? "font-medium" : "text-aviso font-medium"}>
                  {relatorio.posto}
                </span>
                <ChipSituacao tom={TOM_DO_RELATORIO[relatorio.status]}>
                  {STATUS_DO_RELATORIO[relatorio.status]}
                </ChipSituacao>
              </div>
              <p className="text-muted-foreground text-xs">
                {relatorio.data}
                {relatorio.dataInferida ? " (inferida)" : ""}
                {relatorio.periodo ? ` · ${relatorio.periodo}` : ""} ·{" "}
                {relatorio.registros.length === 1
                  ? "1 pessoa"
                  : `${relatorio.registros.length} pessoas`}
                {relatorio.horaDaMensagem ? ` · mensagem das ${relatorio.horaDaMensagem}` : ""}
              </p>
              {relatorio.alertas.length > 0 ? (
                <p className="text-aviso text-xs">
                  {relatorio.alertas.length === 1
                    ? "1 alerta"
                    : `${relatorio.alertas.length} alertas`}
                </p>
              ) : null}
              <Link
                href={hrefDoRelatorio(relatorio.id)}
                className="text-primary inline-flex items-center gap-1 text-xs font-medium hover:underline"
              >
                {relatorio.status === "a_confirmar" ? "Revisar" : "Ver"}
                <ArrowRight className="size-3" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {anteriores.length > 0 ? (
        <details className="text-xs">
          <summary className="text-muted-foreground hover:text-foreground cursor-pointer">
            {anteriores.length === 1
              ? "1 leitura anterior"
              : `${anteriores.length} leituras anteriores`}
          </summary>
          <ul className="text-muted-foreground mt-2 space-y-1">
            {anteriores.map((extracao) => (
              <li key={extracao.id}>
                {extracao.iniciadaEm} · {STATUS_DA_EXTRACAO[extracao.status]} ·{" "}
                {extracao.mensagens === 1 ? "1 mensagem" : `${extracao.mensagens} mensagens`}
                {extracao.erro ? ` · ${extracao.erro}` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </aside>
  );
}

function Situacao({
  leitura,
  prontoAs,
  atual,
  ligada,
  grupoId,
  dia,
}: {
  leitura: EstadoDaLeitura;
  prontoAs: string | null;
  atual: ExtracaoNaTela | undefined;
  ligada: boolean;
  grupoId: string;
  dia: string;
}) {
  // A leitura ja feita continua valendo; desligada, so o que esta por ler para.
  if (!ligada && (leitura === "aguardando" || leitura === "erro")) {
    return (
      <p className="text-muted-foreground">
        Extração desligada: falta a chave da API do Claude. As mensagens continuam sendo coletadas.
      </p>
    );
  }

  switch (leitura) {
    case "sem_mensagens":
      return <p className="text-muted-foreground">Nada a ler neste dia.</p>;
    case "lendo":
      return <p className="text-muted-foreground">Lendo as mensagens…</p>;
    case "aguardando":
      return (
        <p className="text-muted-foreground">
          {prontoAs
            ? `Fica pronto às ${prontoAs}: o dia é lido depois de um tempo sem mensagem nova.`
            : "Há mensagem nova a ler."}
          {atual ? " A leitura abaixo é a anterior e vai ser substituída." : ""}
        </p>
      );
    case "erro":
      return (
        <div className="space-y-2">
          <p className="text-destructive">
            A leitura falhou{atual?.erro ? `: ${atual.erro}` : "."}
          </p>
          <ExtrairAgora grupoId={grupoId} dia={dia} ligada={ligada} variant="default" />
        </div>
      );
    case "lida":
      return atual ? (
        <p className="text-muted-foreground">
          Lida às {atual.iniciadaEm} ·{" "}
          {atual.mensagens === 1 ? "1 mensagem" : `${atual.mensagens} mensagens`}
          {atual.relatorios.length === 0 ? " · nenhum relatório" : ""}
        </p>
      ) : (
        <p className="text-muted-foreground">As mensagens do dia não tinham o que ler.</p>
      );
  }
}
