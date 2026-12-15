import { cookies } from "next/headers";

import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { exigirUsuario } from "@/features/auth/queries";
import { FaixaConsulta } from "@/features/competencias/components/faixa-consulta";
import { IndicadorCompetencia } from "@/features/competencias/components/indicador-competencia";
import { competenciaEmVigor } from "@/features/competencias/queries";
import { BarraDoTopo } from "@/features/navegacao/components/barra-do-topo";
import { BuscaDoPortal } from "@/features/navegacao/components/busca-do-portal";
import { MenuLateral } from "@/features/navegacao/components/menu-lateral";
import { gruposVisiveis } from "@/features/navegacao/itens";
import { contadoresDoMenu } from "@/features/navegacao/queries";

/**
 * Cookie em que o `SidebarProvider` grava aberto/fechado. O nome e uma
 * constante privada de `components/ui/sidebar.tsx` (`SIDEBAR_COOKIE_NAME`);
 * repetido aqui para que o servidor ja renderize o menu no estado certo e nao
 * pisque no primeiro paint.
 */
const COOKIE_MENU = "sidebar_state";

/**
 * Grupo de rotas autenticadas. O `exigirUsuario()` aqui cobre o layout inteiro,
 * mas nao substitui a checagem nas paginas e Server Actions: layout nao roda em
 * toda navegacao e Server Action nenhuma passa por ele. Como a DAL e memoizada
 * com `cache()`, repetir a chamada custa uma consulta so por requisicao.
 *
 * A moldura: o menu direto sobre o fundo e o conteudo num painel com borda,
 * que rola por dentro — a barra do topo fica sempre a vista.
 */
export default async function PortalLayout({ children }: LayoutProps<"/">) {
  const usuario = await exigirUsuario();
  const cookieStore = await cookies();

  // O menu mostra so o que o usuario pode abrir. E conveniencia, nao seguranca:
  // quem digitar a URL de uma area nao liberada esbarra em `exigirAcesso()`.
  const grupos = gruposVisiveis(usuario);

  // A competencia acompanha o portal inteiro: toda tela mostra dados de um
  // periodo, entao o periodo precisa estar visivel em toda tela.
  const [vigor, contadores] = await Promise.all([competenciaEmVigor(), contadoresDoMenu(usuario)]);

  return (
    <SidebarProvider defaultOpen={cookieStore.get(COOKIE_MENU)?.value !== "false"}>
      <MenuLateral
        usuario={{ nome: usuario.nome, login: usuario.login, perfil: usuario.perfil }}
        grupos={grupos}
        contadores={contadores}
      />

      <SidebarInset>
        <BarraDoTopo competencia={<IndicadorCompetencia vigor={vigor} />} />

        {/*
          Consulta de competencia encerrada muda o que TODA tela mostra. A faixa
          fica no layout para nao depender de cada pagina lembrar de avisar.
        */}
        {vigor?.temporaria ? <FaixaConsulta vigor={vigor} /> : null}

        <div className="flex min-h-0 flex-1 flex-col overflow-auto">{children}</div>
      </SidebarInset>

      <BuscaDoPortal grupos={grupos} />
    </SidebarProvider>
  );
}
