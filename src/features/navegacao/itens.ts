import type { AreaPortal } from "@/db/schema";
import { podeAcessar, type SujeitoDoAcesso } from "@/features/acessos/areas";

/**
 * Catalogo do menu lateral: os itens, em que grupo cada um fica e que area
 * cada um exige.
 *
 * O menu segue a ordem do trabalho do mes (operacao diaria, ponto, fechamento,
 * cadastros), e nao as areas: uma area pode dar varios itens em grupos
 * diferentes (`efetivos` aparece em Operacao diaria e em Cadastros; `ponto` da
 * quatro itens). Por isso o catalogo e de **itens**, cada um com a area que
 * exige, e nao um mapa area -> grupo.
 *
 * Item e apresentacao, nao autorizacao: quem decide se alguem entra continua
 * sendo o `exigirAcesso()` da DAL, area a area. O catalogo nao vai para o banco.
 *
 * Modulo puro: e importado pelo layout (servidor) e pelo menu (client). Icone,
 * por ser apresentacao React, fica em `icones.ts`.
 */
export type GrupoDoMenu = "operacao" | "ponto" | "fechamento" | "cadastros" | "rodape";

/** Ordem das chaves = ordem dos grupos no menu. `rodape` fica embaixo, sem titulo. */
export const ROTULOS_DOS_GRUPOS: Record<GrupoDoMenu, string> = {
  operacao: "Operação diária",
  ponto: "Ponto",
  fechamento: "Fechamento",
  cadastros: "Cadastros",
  rodape: "Portal",
};

/** As filas que ganham contador ao lado do item. So leituras baratas. */
export type ContadorDoMenu = "revisao" | "sinalizados";

export type IdDoItem =
  | "efetivos"
  | "revisao"
  | "escala"
  | "movimentacoes"
  | "ocorrencias"
  | "extras"
  | "sinalizados"
  | "conferencia"
  | "pendencias"
  | "envio"
  | "importar-marcacoes"
  | "apontamentos"
  | "regras"
  | "funcionarios"
  | "postos"
  | "escalas"
  | "eventos"
  | "locais"
  | "grupos"
  | "competencias"
  | "acessos";

export type ItemDoMenu = {
  id: IdDoItem;
  rotulo: string;
  href: string;
  area: AreaPortal;
  grupo: GrupoDoMenu;
  contador?: ContadorDoMenu;
};

/** Ordem do array = ordem dentro do grupo. */
export const ITENS_DO_MENU: readonly ItemDoMenu[] = [
  { id: "efetivos", rotulo: "Efetivos", href: "/efetivos", area: "efetivos", grupo: "operacao" },
  {
    id: "revisao",
    rotulo: "Revisão do efetivo",
    href: "/efetivos/revisao",
    area: "efetivos",
    grupo: "operacao",
    contador: "revisao",
  },
  {
    id: "escala",
    rotulo: "Escala dos postos",
    href: "/preenchimento",
    area: "preenchimento",
    grupo: "operacao",
  },
  {
    id: "movimentacoes",
    rotulo: "Movimentações",
    href: "/movimentacoes",
    area: "movimentacoes",
    grupo: "operacao",
  },
  {
    id: "ocorrencias",
    rotulo: "Ocorrências",
    href: "/ocorrencias",
    area: "ocorrencias",
    grupo: "operacao",
  },
  { id: "extras", rotulo: "Horas extras", href: "/extras", area: "extras", grupo: "operacao" },
  {
    id: "sinalizados",
    rotulo: "Dias sinalizados",
    href: "/sinalizacoes",
    area: "sinalizacoes",
    grupo: "operacao",
    contador: "sinalizados",
  },
  { id: "conferencia", rotulo: "Conferência", href: "/ponto", area: "ponto", grupo: "ponto" },
  {
    id: "pendencias",
    rotulo: "Pendências",
    href: "/ponto/pendencias",
    area: "ponto",
    grupo: "ponto",
  },
  {
    id: "envio",
    rotulo: "Envio aos responsáveis",
    href: "/ponto/pendencias/responsaveis",
    area: "ponto",
    grupo: "ponto",
  },
  {
    id: "importar-marcacoes",
    rotulo: "Importar marcações",
    href: "/ponto/importar",
    area: "ponto",
    grupo: "ponto",
  },
  {
    id: "apontamentos",
    rotulo: "Apontamentos",
    href: "/apontamentos",
    area: "apontamentos",
    grupo: "fechamento",
  },
  {
    id: "regras",
    rotulo: "Regras de apontamento",
    href: "/apontamentos/regras",
    area: "apontamentos",
    grupo: "fechamento",
  },
  {
    id: "funcionarios",
    rotulo: "Funcionários",
    href: "/funcionarios",
    area: "funcionarios",
    grupo: "cadastros",
  },
  { id: "postos", rotulo: "Postos", href: "/postos", area: "postos", grupo: "cadastros" },
  { id: "escalas", rotulo: "Escalas", href: "/escalas", area: "escalas", grupo: "cadastros" },
  { id: "eventos", rotulo: "Eventos", href: "/eventos", area: "eventos", grupo: "cadastros" },
  {
    id: "locais",
    rotulo: "Locais e tipos",
    href: "/efetivos/cadastros",
    area: "efetivos",
    grupo: "cadastros",
  },
  {
    id: "grupos",
    rotulo: "Grupos de WhatsApp",
    href: "/efetivos/grupos",
    area: "efetivos",
    grupo: "cadastros",
  },
  {
    id: "competencias",
    rotulo: "Competências",
    href: "/competencias",
    area: "competencias",
    grupo: "rodape",
  },
  { id: "acessos", rotulo: "Acessos", href: "/acessos", area: "acessos", grupo: "rodape" },
];

export type GrupoVisivel = {
  id: GrupoDoMenu;
  rotulo: string;
  /** Nunca vazia: grupo sem item liberado nao aparece. */
  itens: ItemDoMenu[];
};

/**
 * Os grupos que o usuario ve, ja filtrados pelas areas dele. E conveniencia, e
 * nao seguranca: quem digitar a URL de uma area nao liberada esbarra em
 * `exigirAcesso()`.
 */
export function gruposVisiveis(usuario: SujeitoDoAcesso): GrupoVisivel[] {
  return (Object.keys(ROTULOS_DOS_GRUPOS) as GrupoDoMenu[])
    .map((id) => ({
      id,
      rotulo: ROTULOS_DOS_GRUPOS[id],
      itens: ITENS_DO_MENU.filter((item) => item.grupo === id && podeAcessar(usuario, item.area)),
    }))
    .filter((grupo) => grupo.itens.length > 0);
}

/**
 * O item da rota atual: o de `href` mais longo que casa com o caminho. Sem o
 * "mais longo", `/efetivos/revisao/123` marcaria Efetivos, porque tambem comeca
 * com `/efetivos/`.
 */
export function itemDaRota(pathname: string): ItemDoMenu | null {
  let melhor: ItemDoMenu | null = null;

  for (const item of ITENS_DO_MENU) {
    const casa = pathname === item.href || pathname.startsWith(`${item.href}/`);

    if (casa && (!melhor || item.href.length > melhor.href.length)) {
      melhor = item;
    }
  }

  return melhor;
}

/** O caminho da tela, para a barra do topo: grupo e item. */
export function caminhoDaRota(pathname: string): { grupo: string | null; item: ItemDoMenu } | null {
  const item = itemDaRota(pathname);

  if (!item) {
    return null;
  }

  return { grupo: item.grupo === "rodape" ? null : ROTULOS_DOS_GRUPOS[item.grupo], item };
}
