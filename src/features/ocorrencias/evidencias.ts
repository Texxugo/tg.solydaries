import "server-only";

import { formatarTamanho, tipoPelaAssinatura } from "@/features/movimentacoes/arquivos";
import { nomeLimpo } from "@/features/movimentacoes/documentos";

import {
  MAXIMO_DE_EVIDENCIAS,
  TAMANHO_MAXIMO_DA_EVIDENCIA,
  dimensoesDaImagem,
  ehTipoDaEvidencia,
  type TipoDaEvidencia,
} from "./evidencias-regras";

/**
 * As evidencias que chegam no envio da ocorrencia: a conferencia do lado do
 * servidor.
 *
 * O navegador ja reduziu as imagens e as deixou em JPEG ou PNG, mas a action e
 * um POST publico: o tipo e conferido de novo pelos primeiros bytes, o tamanho
 * de novo contra o teto, e as dimensoes sao lidas do proprio arquivo — e o que
 * o memorando usa para desenhar a imagem, entao nao podem vir do cliente.
 */

export type EvidenciaParaGravar = {
  nome: string;
  tipoMime: TipoDaEvidencia;
  largura: number;
  altura: number;
  tamanho: number;
  conteudo: Uint8Array;
};

export type LeituraDasEvidencias =
  { ok: true; evidencias: EvidenciaParaGravar[] } | { ok: false; mensagem: string };

/** Le e confere os arquivos do campo `evidencias`. Arquivo vazio e campo sem escolha. */
export async function lerEvidenciasEnviadas(formData: FormData): Promise<LeituraDasEvidencias> {
  const arquivos = formData
    .getAll("evidencias")
    .filter((valor): valor is File => valor instanceof File && valor.size > 0);

  if (arquivos.length > MAXIMO_DE_EVIDENCIAS) {
    return {
      ok: false,
      mensagem: `Uma ocorrencia aceita no maximo ${MAXIMO_DE_EVIDENCIAS} evidencias.`,
    };
  }

  const evidencias: EvidenciaParaGravar[] = [];

  for (const arquivo of arquivos) {
    if (arquivo.size > TAMANHO_MAXIMO_DA_EVIDENCIA) {
      return {
        ok: false,
        mensagem: `${arquivo.name} tem ${formatarTamanho(arquivo.size)}; o limite e ${formatarTamanho(TAMANHO_MAXIMO_DA_EVIDENCIA)}.`,
      };
    }

    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    const tipo = tipoPelaAssinatura(bytes);

    if (!ehTipoDaEvidencia(tipo)) {
      return { ok: false, mensagem: `${arquivo.name} nao e uma imagem JPG ou PNG.` };
    }

    const dimensoes = dimensoesDaImagem(bytes, tipo);

    if (!dimensoes) {
      return { ok: false, mensagem: `Nao foi possivel ler o tamanho da imagem ${arquivo.name}.` };
    }

    evidencias.push({
      nome: nomeLimpo(arquivo.name, tipo),
      tipoMime: tipo,
      ...dimensoes,
      tamanho: bytes.byteLength,
      conteudo: bytes,
    });
  }

  return { ok: true, evidencias };
}
