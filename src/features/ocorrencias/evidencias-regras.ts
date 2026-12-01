import type { RegrasDoArquivo } from "@/features/movimentacoes/arquivos";

/**
 * As regras das evidencias da ocorrencia — os prints que vao para o memorando.
 *
 * Modulo puro, lido pelo campo de arrastar e soltar (client) e pela action
 * (servidor): as duas pontas precisam do mesmo teto, senao o navegador aceita o
 * que o servidor vai recusar. Mesmo arranjo de `movimentacoes/arquivos.ts`,
 * cujas funcoes de assinatura e tamanho este modulo reusa.
 *
 * **So JPEG e PNG**, e nao o WebP e o PDF das movimentacoes: a evidencia entra
 * **dentro** do `.docx`, e o Word so desenha com seguranca esses dois. A foto
 * reduzida no navegador sai em JPEG por isso; o print em PNG pode seguir como
 * veio, porque texto fica mais nitido sem a compressao do JPEG.
 */

export type TipoDaEvidencia = "image/jpeg" | "image/png";

export const TIPOS_DA_EVIDENCIA: readonly TipoDaEvidencia[] = ["image/jpeg", "image/png"];

/** Quantos prints uma ocorrencia aceita. */
export const MAXIMO_DE_EVIDENCIAS = 6;

/**
 * Teto de cada evidencia **depois** da reducao do navegador. Seis delas (7,5 MB)
 * precisam caber no corpo da Server Action (`next.config.ts`, 9 MB) com folga
 * para o resto do formulario.
 */
export const TAMANHO_MAXIMO_DA_EVIDENCIA = 1.25 * 1024 * 1024;

/** O que o campo e a reducao no navegador aplicam a cada print. */
export const REGRAS_DA_EVIDENCIA: RegrasDoArquivo = {
  tamanhoMaximo: TAMANHO_MAXIMO_DA_EVIDENCIA,
  aceitaPdf: false,
  // So o PNG segue como veio: o JPEG original pode trazer a rotacao no EXIF,
  // que o Word nem sempre respeita. Reduzido, a rotacao ja vem aplicada.
  mantidos: ["image/png"],
  codificacoes: ["image/jpeg"],
  qualidade: 0.82,
  accept: "image/*",
};

export function ehTipoDaEvidencia(tipo: string | null): tipo is TipoDaEvidencia {
  return tipo === "image/jpeg" || tipo === "image/png";
}

/**
 * Largura e altura da imagem, lidas do cabecalho do arquivo — o `.docx` precisa
 * delas para desenhar a evidencia sem distorcer, e o servidor nao tem (nem
 * precisa de) uma biblioteca de imagem para isso.
 *
 * PNG: o bloco IHDR, sempre o primeiro. JPEG: o primeiro marcador SOF, depois
 * de pular os segmentos que vem antes dele. `null` quando o arquivo nao diz.
 */
export function dimensoesDaImagem(
  bytes: Uint8Array,
  tipo: TipoDaEvidencia,
): { largura: number; altura: number } | null {
  const u16 = (posicao: number) => (bytes[posicao] << 8) | bytes[posicao + 1];
  const u32 = (posicao: number) => u16(posicao) * 65536 + u16(posicao + 2);

  if (tipo === "image/png") {
    if (bytes.length < 24) {
      return null;
    }

    const largura = u32(16);
    const altura = u32(20);

    return largura > 0 && altura > 0 ? { largura, altura } : null;
  }

  let posicao = 2;

  while (posicao + 9 < bytes.length) {
    if (bytes[posicao] !== 0xff) {
      return null;
    }

    const marcador = bytes[posicao + 1];

    // Bytes de preenchimento entre segmentos.
    if (marcador === 0xff) {
      posicao += 1;
      continue;
    }

    // SOF0 a SOF15, exceto DHT (C4), JPG (C8) e DAC (CC), que nao sao quadros.
    const ehQuadro = marcador >= 0xc0 && marcador <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marcador);

    if (ehQuadro) {
      const altura = u16(posicao + 5);
      const largura = u16(posicao + 7);

      return largura > 0 && altura > 0 ? { largura, altura } : null;
    }

    posicao += 2 + u16(posicao + 2);
  }

  return null;
}
