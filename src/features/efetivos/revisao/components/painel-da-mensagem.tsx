import { MessageSquare, TriangleAlert } from "lucide-react";
import Link from "next/link";

import { hrefDaImagemDaMensagem, hrefDoDiaDoGrupo } from "@/features/efetivos/coleta/types";
import type { RelatorioParaRevisar } from "@/features/efetivos/revisao/types";

/**
 * A mensagem de onde o relatorio saiu, como chegou — e o que a revisao confere
 * contra a tabela. Embaixo, os pontos que a leitura pediu para conferir e a
 * lideranca citada.
 */
export function PainelDaMensagem({
  relatorio,
  hoje,
}: {
  relatorio: RelatorioParaRevisar;
  hoje: string;
}) {
  const { mensagem } = relatorio;
  const turno = [
    relatorio.periodo === "noturno" ? "Noturno" : relatorio.periodo ? "Diurno" : null,
    relatorio.cidade,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="space-y-4">
      <section className="space-y-2">
        <p className="flex items-center gap-1.5 text-sm">
          <MessageSquare aria-hidden className="text-icone size-3.5 shrink-0" />
          <Link
            href={hrefDoDiaDoGrupo(relatorio.grupo.id, mensagem?.dia ?? hoje, hoje)}
            className="truncate font-medium underline-offset-4 hover:underline"
          >
            {relatorio.grupo.nome}
          </Link>
        </p>

        {mensagem ? (
          <>
            <p className="text-muted-foreground text-xs">
              {mensagem.remetente ? `${mensagem.remetente} · ` : null}
              {mensagem.recebida}
            </p>
            {mensagem.imagem ? (
              <a href={hrefDaImagemDaMensagem(mensagem.id)} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- imagem do banco, servida pela rota protegida */}
                <img
                  src={hrefDaImagemDaMensagem(mensagem.id)}
                  alt="Imagem anexada à mensagem"
                  className="max-h-96 w-full rounded-md border object-contain"
                />
              </a>
            ) : null}
            {mensagem.texto ? (
              <pre className="bg-muted/40 max-h-[28rem] overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
                {mensagem.texto}
              </pre>
            ) : mensagem.imagem ? null : (
              <p className="text-muted-foreground text-sm italic">Sem texto.</p>
            )}
            {mensagem.editada ? (
              <p className="text-muted-foreground text-xs">
                O autor editou a mensagem: a leitura é a da versão corrigida.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-muted-foreground text-sm italic">
            A leitura citou uma mensagem que não existe no dia.
          </p>
        )}
      </section>

      {relatorio.alertas.length > 0 ? (
        <section className="border-aviso/30 bg-aviso/10 space-y-1.5 rounded-md border p-3">
          <h2 className="text-aviso flex items-center gap-1.5 text-sm font-medium">
            <TriangleAlert aria-hidden className="size-3.5" />
            {relatorio.alertas.length}{" "}
            {relatorio.alertas.length === 1 ? "ponto para conferir" : "pontos para conferir"}
          </h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {relatorio.alertas.map((alerta) => (
              <li key={alerta}>{alerta}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {relatorio.lideranca.length > 0 || turno ? (
        <section className="space-y-1 text-sm">
          {turno ? <p className="text-muted-foreground">{turno}</p> : null}
          {relatorio.lideranca.map((lider) => (
            <p key={`${lider.papel}:${lider.nome}`}>
              <span className="text-muted-foreground">{lider.papel}:</span>{" "}
              {lider.pessoa?.nome ?? lider.nome}
              {lider.pessoa ? null : (
                <span className="text-muted-foreground"> (fora do cadastro)</span>
              )}
            </p>
          ))}
        </section>
      ) : null}
    </div>
  );
}
