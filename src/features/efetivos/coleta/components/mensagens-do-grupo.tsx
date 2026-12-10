import { ChevronLeft, ChevronRight, ImageOff, Pencil, Search, X } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { formatarTamanho } from "@/features/movimentacoes/arquivos";

import {
  IDS_STATUS_DA_MENSAGEM,
  MENSAGENS_POR_PAGINA,
  STATUS_DA_MENSAGEM,
  TIPOS_DE_MENSAGEM,
  hrefDaImagemDaMensagem,
  hrefDasMensagens,
  hrefDoGrupo,
  type FiltrosDeMensagens,
  type MensagemColetada,
  type PaginaDeMensagens,
} from "../types";

import { BaixarImagemDeNovo } from "./baixar-imagem-de-novo";

/**
 * As mensagens coletadas de um grupo, como chegaram. Server Component: so o
 * botao "Baixar de novo" precisa do cliente.
 *
 * O texto vai em `whitespace-pre-wrap` porque a tabela colada com tabulacoes e
 * as quebras de linha sao justamente o formato que a extracao vai ler — a tela
 * mostra o que ela vai receber.
 */
export function MensagensDoGrupo({
  grupoId,
  filtros,
  pagina,
}: {
  grupoId: string;
  filtros: FiltrosDeMensagens;
  pagina: PaginaDeMensagens;
}) {
  const filtrado = Boolean(filtros.data || filtros.status);

  return (
    <div className="space-y-4">
      <form method="get" action={hrefDoGrupo(grupoId)} className="flex flex-wrap items-end gap-3">
        <div className="space-y-2">
          <Label htmlFor="filtro-data">Dia</Label>
          <Input id="filtro-data" name="data" type="date" defaultValue={filtros.data ?? ""} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="filtro-status">Status</Label>
          <NativeSelect id="filtro-status" name="status" defaultValue={filtros.status ?? ""}>
            <option value="">Todos</option>
            {IDS_STATUS_DA_MENSAGEM.map((status) => (
              <option key={status} value={status}>
                {STATUS_DA_MENSAGEM[status]}
              </option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="secondary">
          <Search aria-hidden />
          Filtrar
        </Button>
        {filtrado ? (
          <Button asChild variant="ghost">
            <Link href={hrefDoGrupo(grupoId)}>
              <X aria-hidden />
              Limpar
            </Link>
          </Button>
        ) : null}
      </form>

      {pagina.mensagens.length === 0 ? (
        <p className="text-muted-foreground py-10 text-center text-sm">
          {filtrado ? "Nenhuma mensagem neste recorte." : "Nenhuma mensagem coletada ainda."}
        </p>
      ) : (
        <ol className="space-y-3">
          {pagina.mensagens.map((mensagem) => (
            <li key={mensagem.id}>
              <Mensagem mensagem={mensagem} />
            </li>
          ))}
        </ol>
      )}

      <Paginacao grupoId={grupoId} filtros={filtros} pagina={pagina} />
    </div>
  );
}

function Mensagem({ mensagem }: { mensagem: MensagemColetada }) {
  return (
    <Card size="sm">
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm">
            <span className="font-medium">{mensagem.remetenteNome ?? "Sem nome"}</span>
            {mensagem.remetenteTelefone ? (
              <span className="text-muted-foreground"> · {mensagem.remetenteTelefone}</span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground text-xs" title={`Recebida ${mensagem.recebida}`}>
              {mensagem.enviada}
            </span>
            <Badge variant="outline">{TIPOS_DE_MENSAGEM[mensagem.tipo]}</Badge>
            <Badge variant={mensagem.status === "erro" ? "destructive" : "secondary"}>
              {STATUS_DA_MENSAGEM[mensagem.status]}
            </Badge>
          </div>
        </div>

        {mensagem.tipo === "imagem" ? <Imagem mensagem={mensagem} /> : null}

        {mensagem.texto ? (
          <p className="bg-muted/50 overflow-x-auto rounded-md p-3 font-mono text-xs whitespace-pre-wrap">
            {mensagem.texto}
          </p>
        ) : mensagem.tipo === "outro" ? (
          <p className="text-muted-foreground text-sm">
            Sem texto nem imagem (audio, figurinha, reacao...). O conteudo esta no payload.
          </p>
        ) : null}

        {mensagem.editada ? (
          <details className="text-sm">
            <summary className="text-muted-foreground flex cursor-pointer items-center gap-1">
              <Pencil className="size-3.5" aria-hidden />
              Editada em {mensagem.editada} — ver o texto original
            </summary>
            <p className="bg-muted/50 mt-2 overflow-x-auto rounded-md p-3 font-mono text-xs whitespace-pre-wrap">
              {mensagem.textoOriginal ?? "(sem texto)"}
            </p>
          </details>
        ) : null}

        <details className="text-sm">
          <summary className="text-muted-foreground cursor-pointer">
            Payload da Z-API ({mensagem.messageId})
          </summary>
          <pre className="bg-muted/50 mt-2 max-h-80 overflow-auto rounded-md p-3 text-xs">
            {mensagem.payload}
          </pre>
        </details>
      </CardContent>
    </Card>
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
          className="max-h-96 rounded-md border"
        />
        {mensagem.imagemTamanho ? (
          <span className="text-muted-foreground mt-1 block text-xs">
            {formatarTamanho(mensagem.imagemTamanho)} · abrir em outra aba
          </span>
        ) : null}
      </a>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-dashed p-3 text-sm">
      <ImageOff className="text-muted-foreground size-4" aria-hidden />
      <span className="text-muted-foreground">
        {mensagem.imagemStatus === "falhou"
          ? `A imagem nao foi baixada: ${mensagem.imagemErro ?? "motivo nao registrado"}`
          : "Imagem ainda nao baixada."}
      </span>
      <BaixarImagemDeNovo mensagemId={mensagem.id} />
    </div>
  );
}

function Paginacao({
  grupoId,
  filtros,
  pagina,
}: {
  grupoId: string;
  filtros: FiltrosDeMensagens;
  pagina: PaginaDeMensagens;
}) {
  if (pagina.total === 0) {
    return null;
  }

  const primeiro = (pagina.pagina - 1) * MENSAGENS_POR_PAGINA + 1;
  const ultimo = Math.min(pagina.pagina * MENSAGENS_POR_PAGINA, pagina.total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted-foreground text-sm">
        {pagina.total === 1
          ? "1 mensagem"
          : `Mostrando ${primeiro}–${ultimo} de ${pagina.total} mensagens`}
        {pagina.paginas > 1 ? ` · pagina ${pagina.pagina} de ${pagina.paginas}` : null}
      </p>

      {pagina.paginas > 1 ? (
        <div className="flex items-center gap-2">
          <Passo
            href={hrefDasMensagens(grupoId, { ...filtros, pagina: pagina.pagina - 1 })}
            disponivel={pagina.pagina > 1}
          >
            <ChevronLeft aria-hidden />
            Anterior
          </Passo>
          <Passo
            href={hrefDasMensagens(grupoId, { ...filtros, pagina: pagina.pagina + 1 })}
            disponivel={pagina.pagina < pagina.paginas}
          >
            Proxima
            <ChevronRight aria-hidden />
          </Passo>
        </div>
      ) : null}
    </div>
  );
}

/** Nas pontas o passo nao existe — botao desabilitado, e nao link para pagina nenhuma. */
function Passo({
  href,
  disponivel,
  children,
}: {
  href: string;
  disponivel: boolean;
  children: React.ReactNode;
}) {
  if (!disponivel) {
    return (
      <Button variant="outline" size="sm" disabled>
        {children}
      </Button>
    );
  }

  return (
    <Button asChild variant="outline" size="sm">
      <Link href={href}>{children}</Link>
    </Button>
  );
}
