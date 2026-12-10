import "server-only";

import { eq, sql } from "drizzle-orm";

import { db } from "@/db";
import { gruposDetectados, gruposEfetivo, mensagensEfetivo } from "@/db/schema";

import type { MensagemDeGrupo } from "./webhook";

/**
 * A gravacao crua de uma mensagem de grupo: a unica coisa que o webhook faz
 * antes de responder a Z-API.
 *
 * Nada aqui le o conteudo. Grupo cadastrado e ativo grava a mensagem como veio;
 * grupo desconhecido so entra na fila do cadastro (`grupos_detectados`), sem o
 * conteudo; grupo desativado e ignorado.
 *
 * Erro aqui **lanca** de proposito: quem chama responde 500 e a Z-API reentrega,
 * e o `message_id` unico faz a reentrega cair na mesma linha. O download da
 * imagem nao passa por aqui — ele acontece depois da resposta, e falhar nele
 * nao pede reentrega nenhuma.
 */

export type ResultadoDaColeta =
  | { resultado: "gravada"; mensagemId: string; baixarImagem: boolean }
  | { resultado: "duplicada" }
  | { resultado: "grupo_nao_cadastrado" }
  | { resultado: "grupo_desativado" };

export async function coletarMensagemDeGrupo(
  mensagem: MensagemDeGrupo,
): Promise<ResultadoDaColeta> {
  const [grupo] = await db
    .select({ id: gruposEfetivo.id, ativo: gruposEfetivo.ativo })
    .from(gruposEfetivo)
    .where(eq(gruposEfetivo.grupoId, mensagem.grupoId))
    .limit(1);

  if (!grupo) {
    await registrarGrupoDetectado(mensagem);
    return { resultado: "grupo_nao_cadastrado" };
  }

  if (!grupo.ativo) {
    return { resultado: "grupo_desativado" };
  }

  const valores = {
    messageId: mensagem.messageId,
    grupoEfetivoId: grupo.id,
    remetenteTelefone: mensagem.remetenteTelefone,
    remetenteNome: mensagem.remetenteNome,
    texto: mensagem.texto,
    editadaEm: mensagem.editada ? new Date() : null,
    tipo: mensagem.tipo,
    imagemUrl: mensagem.imagemUrl,
    imagemStatus: mensagem.imagemUrl ? ("pendente" as const) : null,
    payload: mensagem.payload,
    enviadaEm: mensagem.enviadaEm,
  };

  const excluded = (coluna: string) => sql.raw(`excluded.${coluna}`);

  // A reentrega (mesmo `message_id`) nao muda nada. A edicao muda o texto, e o
  // da primeira versao fica em `texto_original` — a extracao precisa saber que
  // o efetivo foi corrigido, e o que dizia antes.
  const gravada = mensagem.editada
    ? await db
        .insert(mensagensEfetivo)
        .values(valores)
        .onConflictDoUpdate({
          target: mensagensEfetivo.messageId,
          set: {
            textoOriginal: sql`coalesce(${mensagensEfetivo.textoOriginal}, ${mensagensEfetivo.texto})`,
            texto: excluded("texto"),
            editadaEm: excluded("editada_em"),
            payload: excluded("payload"),
            // Texto novo e outro efetivo: o dia precisa ser lido de novo,
            // mesmo que ja tenha sido extraido (ou esteja sendo, agora). A
            // reentrega da mesma edicao nao muda nada.
            status: sql`case when ${mensagensEfetivo.texto} is distinct from excluded.texto then 'pendente'::mensagem_efetivo_status else ${mensagensEfetivo.status} end`,
          },
        })
        .returning({ id: mensagensEfetivo.id, imagemStatus: mensagensEfetivo.imagemStatus })
    : await db
        .insert(mensagensEfetivo)
        .values(valores)
        .onConflictDoNothing({ target: mensagensEfetivo.messageId })
        .returning({ id: mensagensEfetivo.id, imagemStatus: mensagensEfetivo.imagemStatus });

  const linha = gravada[0];

  if (!linha) {
    return { resultado: "duplicada" };
  }

  return {
    resultado: "gravada",
    mensagemId: linha.id,
    // A edicao de uma imagem ja baixada so troca a legenda.
    baixarImagem: linha.imagemStatus === "pendente",
  };
}

/**
 * Anota que o grupo mandou mensagem — so o nome e quando, nunca o conteudo. A
 * reentrega conta de novo: guardar o `message_id` para evita-la seria guardar
 * o que este cadastro existe justamente para nao guardar.
 */
async function registrarGrupoDetectado(mensagem: MensagemDeGrupo) {
  await db
    .insert(gruposDetectados)
    .values({
      grupoId: mensagem.grupoId,
      nome: mensagem.grupoNome,
      primeiraMensagemEm: mensagem.enviadaEm,
      ultimaMensagemEm: mensagem.enviadaEm,
    })
    .onConflictDoUpdate({
      target: gruposDetectados.grupoId,
      set: {
        nome: sql`coalesce(excluded.nome, ${gruposDetectados.nome})`,
        ultimaMensagemEm: sql`greatest(excluded.ultima_mensagem_em, ${gruposDetectados.ultimaMensagemEm})`,
        mensagens: sql`${gruposDetectados.mensagens} + 1`,
      },
    });
}
