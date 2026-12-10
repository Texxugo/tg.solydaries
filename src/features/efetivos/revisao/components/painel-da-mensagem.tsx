import { TriangleAlert } from "lucide-react";
import Link from "next/link";

import { hrefDaImagemDaMensagem, hrefDoGrupo } from "@/features/efetivos/coleta/types";
import type { RelatorioParaRevisar } from "@/features/efetivos/revisao/types";

/**
 * A mensagem de onde o relatorio saiu, como chegou — e o que a revisao confere
 * contra o formulario. Mais os alertas da leitura e a lideranca citada.
 */
export function PainelDaMensagem({ relatorio }: { relatorio: RelatorioParaRevisar }) {
  const { mensagem } = relatorio;

  return (
    <div className="space-y-4">
      <section className="bg-card space-y-2 rounded-xl border p-4">
        <h2 className="text-sm font-medium">Mensagem</h2>
        {mensagem ? (
          <>
            <p className="text-muted-foreground text-xs">
              {mensagem.recebida}
              {mensagem.remetente ? ` · ${mensagem.remetente}` : null}
              {mensagem.editada ? " · editada pelo autor" : null} ·{" "}
              <Link
                href={hrefDoGrupo(relatorio.grupo.id)}
                className="underline-offset-4 hover:underline"
              >
                {relatorio.grupo.nome}
              </Link>
            </p>
            {mensagem.imagem ? (
              <a href={hrefDaImagemDaMensagem(mensagem.id)} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- imagem do banco, servida pela rota protegida */}
                <img
                  src={hrefDaImagemDaMensagem(mensagem.id)}
                  alt="Imagem anexada a mensagem"
                  className="max-h-[32rem] w-full rounded-lg border object-contain"
                />
              </a>
            ) : null}
            {mensagem.texto ? (
              <pre className="max-h-[32rem] overflow-auto font-sans text-sm whitespace-pre-wrap">
                {mensagem.texto}
              </pre>
            ) : mensagem.imagem ? null : (
              <p className="text-muted-foreground text-sm italic">Sem texto.</p>
            )}
          </>
        ) : (
          <p className="text-muted-foreground text-sm italic">
            A leitura citou uma mensagem que nao existe no dia.
          </p>
        )}
      </section>

      {relatorio.alertas.length > 0 ? (
        <section className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-50 p-4 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <TriangleAlert aria-hidden className="size-4" />
            Alertas da leitura
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {relatorio.alertas.map((alerta) => (
              <li key={alerta}>{alerta}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {relatorio.lideranca.length > 0 || relatorio.cidade || relatorio.periodo ? (
        <section className="bg-card space-y-1 rounded-xl border p-4 text-sm">
          {relatorio.periodo || relatorio.cidade ? (
            <p className="text-muted-foreground">
              {[
                relatorio.periodo === "noturno" ? "Noturno" : relatorio.periodo ? "Diurno" : null,
                relatorio.cidade,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}
          {relatorio.lideranca.map((lider) => (
            <p key={`${lider.papel}:${lider.nome}`}>
              <span className="text-muted-foreground">{lider.papel}:</span>{" "}
              {lider.pessoa?.nome ?? lider.nome}
              {lider.pessoa ? null : (
                <span className="text-muted-foreground italic"> (fora do cadastro)</span>
              )}
            </p>
          ))}
        </section>
      ) : null}
    </div>
  );
}
