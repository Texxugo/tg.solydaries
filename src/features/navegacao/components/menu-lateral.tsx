"use client";

import { House, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

import { iconesDoItem } from "../icones";
import { itemDaRota, type ContadorDoMenu, type GrupoVisivel, type ItemDoMenu } from "../itens";
import type { UsuarioDoMenu } from "../types";
import { abrirBusca } from "./busca-do-portal";
import { MenuUsuario } from "./menu-usuario";
import { Tecla } from "@/components/tecla";

/**
 * O menu do portal: grupos fixos, sempre abertos, na ordem do trabalho do mes.
 * Com a densidade compacta tudo cabe numa altura de tela de desktop, e por isso
 * nao ha mais modulo que expande.
 *
 * Os dados chegam prontos do layout, ja filtrados pelo que este usuario
 * enxerga; o menu so desenha e marca a rota atual.
 */
export function MenuLateral({
  usuario,
  grupos,
  contadores,
}: {
  usuario: UsuarioDoMenu;
  grupos: GrupoVisivel[];
  contadores: Partial<Record<ContadorDoMenu, number>>;
}) {
  const pathname = usePathname();
  const ativo = itemDaRota(pathname);
  const doCorpo = grupos.filter((grupo) => grupo.id !== "rodape");
  const doRodape = grupos.find((grupo) => grupo.id === "rodape");

  return (
    <Sidebar variant="inset">
      <SidebarHeader className="gap-1 pt-2.5 pb-1">
        <div className="flex h-7 items-center gap-2 px-2">
          <span className="bg-foreground text-background flex size-5 items-center justify-center rounded-[5px] text-[10px] font-semibold">
            TG
          </span>
          <span className="text-sm font-semibold">Portal TG</span>
        </div>

        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={abrirBusca} className="text-muted-foreground">
              <Search className="text-icone" aria-hidden />
              <span>Buscar</span>
            </SidebarMenuButton>
            <SidebarMenuBadge className="pointer-events-none">
              <Tecla>Ctrl K</Tecla>
            </SidebarMenuBadge>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={pathname === "/"}>
              <Link href="/">
                <House className="text-icone" aria-hidden />
                <span>Início</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="gap-0">
        {doCorpo.map((grupo) => (
          <SidebarGroup key={grupo.id} className="py-1">
            <SidebarGroupLabel className="h-[22px] font-normal">{grupo.rotulo}</SidebarGroupLabel>
            <SidebarMenu className="gap-0">
              {grupo.itens.map((item) => (
                <ItemDoMenuLateral
                  key={item.id}
                  item={item}
                  ativo={ativo?.id === item.id}
                  contador={item.contador ? contadores[item.contador] : undefined}
                />
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter className="gap-1 pt-1 pb-2.5">
        {doRodape ? (
          <SidebarMenu className="gap-0">
            {doRodape.itens.map((item) => (
              <ItemDoMenuLateral key={item.id} item={item} ativo={ativo?.id === item.id} />
            ))}
          </SidebarMenu>
        ) : null}
        <MenuUsuario usuario={usuario} />
      </SidebarFooter>
    </Sidebar>
  );
}

function ItemDoMenuLateral({
  item,
  ativo,
  contador,
}: {
  item: ItemDoMenu;
  ativo: boolean;
  contador?: number;
}) {
  const Icone = iconesDoItem[item.id];

  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={ativo}>
        <Link href={item.href}>
          <Icone className="text-icone" aria-hidden />
          <span>{item.rotulo}</span>
        </Link>
      </SidebarMenuButton>
      {contador ? (
        <SidebarMenuBadge className="text-muted-foreground font-normal tabular-nums">
          {contador}
        </SidebarMenuBadge>
      ) : null}
    </SidebarMenuItem>
  );
}
