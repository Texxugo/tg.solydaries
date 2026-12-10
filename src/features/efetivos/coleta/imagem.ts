import "server-only";

import { and, eq, ne, sql } from "drizzle-orm";

import { db } from "@/db";
import { mensagensEfetivo } from "@/db/schema";
import { tipoPelaAssinatura } from "@/features/movimentacoes/arquivos";

/**
 * O download da imagem de uma mensagem de grupo (o print da planilha) para o
 * banco.
 *
 * Roda **depois** de o webhook responder (`after()`), porque o link da Z-API
 * expira mas nao no tempo de uma resposta — e a Z-API nao precisa esperar o
 * download para saber que a mensagem chegou. Tambem e o que o botao "Baixar de
 * novo" da tela chama.
 *
 * Nunca lanca: toda falha vira `imagem_status = 'falhou'` com o motivo, que a
 * tela mostra. A mensagem continua gravada e pendente; so a imagem falta.
 */

/** Print de planilha tem centenas de KB; foto de celular, poucos MB. */
export const TAMANHO_MAXIMO_DA_IMAGEM = 10 * 1024 * 1024;

const TEMPO_MAXIMO_MS = 20_000;

export type DownloadDaImagem = { ok: true } | { ok: false; erro: string };

/** Le o corpo ate o teto, sem bufferizar o que passar dele. */
async function lerAteOTeto(resposta: Response): Promise<Uint8Array | null> {
  const declarado = Number(resposta.headers.get("content-length") ?? 0);

  if (declarado > TAMANHO_MAXIMO_DA_IMAGEM) {
    return null;
  }

  if (!resposta.body) {
    return new Uint8Array();
  }

  const leitor = resposta.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;

  for (;;) {
    const { done, value } = await leitor.read();

    if (done) {
      break;
    }

    total += value.byteLength;

    if (total > TAMANHO_MAXIMO_DA_IMAGEM) {
      await leitor.cancel();
      return null;
    }

    partes.push(value);
  }

  const bytes = new Uint8Array(total);
  let posicao = 0;

  for (const parte of partes) {
    bytes.set(parte, posicao);
    posicao += parte.byteLength;
  }

  return bytes;
}

/** O motivo da falha nas palavras da tela, sem o link (ele carrega token da Z-API). */
async function baixar(url: string): Promise<{ bytes: Uint8Array; mime: string } | string> {
  let endereco: URL;

  try {
    endereco = new URL(url);
  } catch {
    return "Link da imagem invalido.";
  }

  // So https: o link vem do payload, e e o segredo da URL do webhook que diz
  // que ele veio da Z-API — nao ha motivo para seguir outra coisa.
  if (endereco.protocol !== "https:") {
    return "O link da imagem nao e https.";
  }

  let resposta: Response;

  try {
    resposta = await fetch(endereco, {
      signal: AbortSignal.timeout(TEMPO_MAXIMO_MS),
      redirect: "follow",
      cache: "no-store",
    });
  } catch (erro) {
    return erro instanceof Error && erro.name === "TimeoutError"
      ? "O download passou de 20 segundos."
      : "Nao foi possivel conectar ao endereco da imagem.";
  }

  if (!resposta.url.startsWith("https:")) {
    return "O link da imagem redirecionou para fora do https.";
  }

  if (!resposta.ok) {
    return resposta.status === 403 || resposta.status === 404 || resposta.status === 410
      ? `O link da imagem nao vale mais (HTTP ${resposta.status}).`
      : `O servidor da imagem respondeu HTTP ${resposta.status}.`;
  }

  const bytes = await lerAteOTeto(resposta).catch(() => undefined);

  if (bytes === undefined) {
    return "O download foi interrompido.";
  }

  if (bytes === null) {
    return "A imagem passa de 10 MB.";
  }

  // O tipo pelos primeiros bytes, e nao pelo cabecalho da resposta: e o que a
  // rota da imagem vai declarar ao navegador.
  const mime = tipoPelaAssinatura(bytes);

  if (!mime || !mime.startsWith("image/")) {
    return "O arquivo baixado nao e JPEG, PNG nem WebP.";
  }

  return { bytes, mime };
}

export async function baixarImagemDaMensagem(mensagemId: string): Promise<DownloadDaImagem> {
  try {
    const [mensagem] = await db
      .select({ url: mensagensEfetivo.imagemUrl, status: mensagensEfetivo.imagemStatus })
      .from(mensagensEfetivo)
      .where(eq(mensagensEfetivo.id, mensagemId))
      .limit(1);

    if (!mensagem?.url) {
      return { ok: false, erro: "A mensagem nao tem imagem." };
    }

    if (mensagem.status === "baixada") {
      return { ok: true };
    }

    const baixado = await baixar(mensagem.url);

    if (typeof baixado === "string") {
      await db
        .update(mensagensEfetivo)
        .set({ imagemStatus: "falhou", imagemErro: baixado })
        // Dois downloads da mesma imagem (o `after()` e o botao): o que
        // conseguiu nao e desfeito pelo que falhou.
        .where(
          and(eq(mensagensEfetivo.id, mensagemId), ne(mensagensEfetivo.imagemStatus, "baixada")),
        );

      return { ok: false, erro: baixado };
    }

    await db
      .update(mensagensEfetivo)
      .set({
        imagem: baixado.bytes,
        imagemMime: baixado.mime,
        imagemTamanho: baixado.bytes.byteLength,
        imagemStatus: "baixada",
        imagemErro: null,
        // A extracao tira da fila a mensagem cuja imagem nao tinha baixado.
        // Agora ha o que ler: ela volta, e o dia e lido de novo.
        status: sql`case when ${mensagensEfetivo.status} in ('ignorada', 'extraida', 'erro') then 'pendente'::mensagem_efetivo_status else ${mensagensEfetivo.status} end`,
      })
      .where(eq(mensagensEfetivo.id, mensagemId));

    return { ok: true };
  } catch (erro) {
    console.error("Falha ao gravar a imagem da mensagem de efetivo", { mensagemId, erro });
    return { ok: false, erro: "Nao foi possivel gravar a imagem." };
  }
}
