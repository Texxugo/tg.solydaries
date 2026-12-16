import { ImageOff } from "lucide-react";

import { formatarTelefone } from "@/features/funcionarios/telefone";
import { formatarTamanho } from "@/features/movimentacoes/arquivos";

import { hrefDaImagemDaMensagem, type MensagemColetada } from "../types";

import { BaixarImagemDeNovo } from "./baixar-imagem-de-novo";
import { DetalhesDaMensagem } from "./detalhes-da-mensagem";

/**
 * As mensagens de um dia do grupo, em linha do tempo: hora, remetente e o
 * conteudo como chegou. Server Component: so o "⋯" e o "Baixar de novo"
 * precisam do cliente.
 *
 * O texto vai em bloco monoespacado com `whitespace-pre-wrap` porque a tabela
 * colada com tabulacoes e as quebras de linha sao justamente o formato que a
 * extracao le — a tela mostra o que ela vai receber.
 */
export function LinhaDoTempo({ mensagens }: { mensagens: MensagemColetada[] }) {
  if (mensagens.length === 0) {
    return <p className="text-muted-foreground py-10 text-center">Nenhuma mensagem neste dia.</p>;
  }

  return (
    <ol className="space-y-5">
      {mensagens.map((mensagem) => (
        <li key={mensagem.id} className="grid grid-cols-[48px_1fr] gap-3">
          <time
            className="text-muted-foreground pt-0.5 font-mono text-xs tabular-nums"
            title={`Recebida ${mensagem.recebida}`}
          >
            {mensagem.hora}
          </time>

          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-x-2">
              <span className="font-medium">{mensagem.remetenteNome ?? "Sem nome"}</span>
              {mensagem.remetenteTelefone ? (
                <span className="text-muted-foreground tabular-nums">
                  {formatarTelefone(mensagem.remetenteTelefone)}
                </span>
              ) : null}
              {mensagem.editada ? (
                <span className="text-muted-foreground text-xs">editada às {mensagem.editada}</span>
              ) : null}
              {mensagem.status === "erro" ? (
                <span className="text-destructive text-xs">erro na leitura</span>
              ) : null}
              <DetalhesDaMensagem
                messageId={mensagem.messageId}
                textoOriginal={mensagem.editada ? (mensagem.textoOriginal ?? "(sem texto)") : null}
                payload={mensagem.payload}
              />
            </div>

            {mensagem.tipo === "imagem" ? <Imagem mensagem={mensagem} /> : null}

            {mensagem.texto ? (
              <p className="bg-muted/50 overflow-x-auto rounded-md border p-3 font-mono text-xs whitespace-pre-wrap">
                {mensagem.texto}
              </p>
            ) : mensagem.tipo === "outro" ? (
              <p className="text-muted-foreground">
                Sem texto nem imagem (áudio, figurinha, reação…). O conteúdo está no payload.
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Imagem({ mensagem }: { mensagem: MensagemColetada }) {
  if (mensagem.imagemStatus === "baixada") {
    const href = hrefDaImagemDaMensagem(mensagem.id);

    return (
      <a href={href} target="_blank" rel="noreferrer" className="block w-fit">
        {/* A imagem vem do banco por uma rota autenticada; o otimizador do
            `next/image` nao teria como busca-la com a sessao de quem abriu. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={href}
          alt={`Imagem enviada por ${mensagem.remetenteNome ?? "remetente sem nome"}`}
          loading="lazy"
          className="max-h-64 rounded-md border"
        />
        <span className="text-muted-foreground mt-1 block text-xs">
          {mensagem.imagemTamanho ? `${formatarTamanho(mensagem.imagemTamanho)} · ` : null}
          abrir em outra aba
        </span>
      </a>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-dashed p-3">
      <ImageOff className="text-muted-foreground size-4" aria-hidden />
      <span className="text-muted-foreground flex-1">
        {mensagem.imagemStatus === "falhou"
          ? `A imagem não foi baixada: ${mensagem.imagemErro ?? "motivo não registrado"}`
          : "Imagem ainda não baixada."}
      </span>
      <BaixarImagemDeNovo mensagemId={mensagem.id} />
    </div>
  );
}
