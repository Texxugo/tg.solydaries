"use client";

import { Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import { Tecla } from "@/components/tecla";
import { hrefDaLista } from "@/lib/url";
import { cn } from "@/lib/utils";

const ESPERA = 250;

/**
 * A busca da lista: filtra enquanto se digita (com espera curta) e guarda o
 * termo em `?busca=`, voltando para a primeira pagina. `/` foca o campo de
 * qualquer lugar da tela, desde que nao se esteja digitando em outro campo.
 *
 * Quem le o termo continua sendo a pagina, pelo Zod: o campo so navega.
 */
export function BuscaDaLista({
  placeholder = "Buscar",
  className,
}: {
  placeholder?: string;
  className?: string;
}) {
  const router = useRouter();
  const caminho = usePathname();
  const parametros = useSearchParams();
  const [termo, setTermo] = useState(parametros.get("busca") ?? "");
  const [, iniciar] = useTransition();
  const campo = useRef<HTMLInputElement>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key !== "/" || evento.ctrlKey || evento.metaKey || evento.altKey) {
        return;
      }

      const alvo = evento.target as HTMLElement | null;

      if (alvo?.closest("input, textarea, select, [contenteditable=true]")) {
        return;
      }

      evento.preventDefault();
      campo.current?.focus();
      campo.current?.select();
    }

    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  useEffect(() => () => clearTimeout(espera.current), []);

  function mudar(valor: string) {
    setTermo(valor);
    clearTimeout(espera.current);
    espera.current = setTimeout(() => {
      iniciar(() => {
        router.replace(hrefDaLista(caminho, parametros, { busca: valor.trim(), pagina: null }), {
          scroll: false,
        });
      });
    }, ESPERA);
  }

  return (
    <label
      className={cn(
        "border-input focus-within:border-ring focus-within:ring-ring/30 flex h-7 w-64 items-center gap-1.5 rounded-md border px-2 focus-within:ring-2",
        className,
      )}
    >
      <Search className="text-icone size-3.5 shrink-0" aria-hidden />
      <input
        ref={campo}
        type="search"
        value={termo}
        onChange={(evento) => mudar(evento.target.value)}
        onKeyDown={(evento) => {
          if (evento.key === "Escape" && termo) {
            evento.stopPropagation();
            mudar("");
          }
        }}
        placeholder={placeholder}
        aria-label={placeholder}
        className="placeholder:text-muted-foreground min-w-0 flex-1 bg-transparent outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {termo ? null : <Tecla>/</Tecla>}
    </label>
  );
}
