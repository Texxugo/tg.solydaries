"use client";

import { CornerDownLeft, MapPin, Search, User } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { Tecla } from "@/components/tecla";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

import { buscarNoPortal } from "../actions";
import { iconesDoItem } from "../icones";
import type { GrupoVisivel, ItemDoMenu } from "../itens";
import type { ResultadoDaBusca } from "../types";

const EVENTO_ABRIR = "portal:abrir-busca";

/** O botao "Buscar" do menu abre a mesma busca do Ctrl+K. */
export function abrirBusca() {
  window.dispatchEvent(new Event(EVENTO_ABRIR));
}

/** Sem acento e sem caixa: "funcionarios" acha "Funcionários". */
function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

type Opcao =
  | { tipo: "tela"; item: ItemDoMenu; grupo: string }
  | { tipo: "banco"; resultado: ResultadoDaBusca };

/**
 * A busca global do portal (Ctrl+K): as telas do menu, filtradas aqui mesmo, e
 * funcionarios e postos, procurados no servidor enquanto se digita. Setas
 * andam, Enter abre, Esc fecha.
 */
export function BuscaDoPortal({ grupos }: { grupos: GrupoVisivel[] }) {
  const [aberta, setAberta] = useState(false);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "k") {
        evento.preventDefault();
        setAberta((atual) => !atual);
      }
    }

    function aoPedir() {
      setAberta(true);
    }

    window.addEventListener("keydown", aoTeclar);
    window.addEventListener(EVENTO_ABRIR, aoPedir);

    return () => {
      window.removeEventListener("keydown", aoTeclar);
      window.removeEventListener(EVENTO_ABRIR, aoPedir);
    };
  }, []);

  return (
    <Dialog open={aberta} onOpenChange={setAberta}>
      <DialogContent
        showCloseButton={false}
        className="top-[20%] max-w-[560px] translate-y-0 gap-0 overflow-hidden p-0"
      >
        <DialogTitle className="sr-only">Buscar no portal</DialogTitle>
        {/* Montado so com o modal aberto: o termo recomeca vazio a cada abertura. */}
        {aberta ? <Conteudo grupos={grupos} aoEscolher={() => setAberta(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function Conteudo({ grupos, aoEscolher }: { grupos: GrupoVisivel[]; aoEscolher: () => void }) {
  const router = useRouter();
  const [termo, setTermo] = useState("");
  const [doBanco, setDoBanco] = useState<{ termo: string; itens: ResultadoDaBusca[] }>({
    termo: "",
    itens: [],
  });
  const [destacado, setDestacado] = useState(0);
  const [buscando, iniciar] = useTransition();
  const ultimoPedido = useRef(0);

  const telas = useMemo(() => {
    const alvo = normalizar(termo.trim());

    return grupos.flatMap((grupo) =>
      grupo.itens
        .filter((item) => !alvo || normalizar(item.rotulo).includes(alvo))
        .map((item): Opcao => ({ tipo: "tela", item, grupo: grupo.rotulo })),
    );
  }, [grupos, termo]);

  // A resposta so vale para o termo que a pediu: uma resposta lenta de "ma" nao
  // pode sobrescrever a de "maria", que chegou antes.
  const doTermo = doBanco.termo === termo.trim() ? doBanco.itens : [];
  const opcoes: Opcao[] = [
    ...telas,
    ...doTermo.map((resultado): Opcao => ({ tipo: "banco", resultado })),
  ];
  const indice = Math.min(destacado, Math.max(opcoes.length - 1, 0));

  function aoDigitar(valor: string) {
    setTermo(valor);
    setDestacado(0);

    const limpo = valor.trim();
    const pedido = ++ultimoPedido.current;

    if (limpo.length < 2) {
      return;
    }

    // Espera curta: sem ela, cada tecla seria uma consulta.
    window.setTimeout(() => {
      if (pedido !== ultimoPedido.current) {
        return;
      }

      iniciar(async () => {
        const itens = await buscarNoPortal(limpo);

        if (pedido === ultimoPedido.current) {
          setDoBanco({ termo: limpo, itens });
        }
      });
    }, 180);
  }

  function abrir(opcao: Opcao | undefined) {
    if (!opcao) {
      return;
    }

    aoEscolher();
    router.push(opcao.tipo === "tela" ? opcao.item.href : opcao.resultado.href);
  }

  function aoTeclar(evento: React.KeyboardEvent) {
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      setDestacado(Math.min(indice + 1, opcoes.length - 1));
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setDestacado(Math.max(indice - 1, 0));
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      abrir(opcoes[indice]);
    }
  }

  return (
    <div onKeyDown={aoTeclar}>
      <div className="flex h-11 items-center gap-2 border-b px-3">
        <Search className="text-icone size-4" aria-hidden />
        <input
          autoFocus
          value={termo}
          onChange={(evento) => aoDigitar(evento.target.value)}
          placeholder="Buscar tela, funcionário ou posto…"
          className="placeholder:text-muted-foreground h-full flex-1 bg-transparent text-sm outline-none"
          aria-label="Buscar no portal"
        />
        {buscando ? <span className="text-muted-foreground text-xs">Buscando…</span> : null}
      </div>

      <ul className="max-h-[360px] overflow-y-auto p-1.5" role="listbox">
        {opcoes.length === 0 ? (
          <li className="text-muted-foreground px-2 py-6 text-center">
            {termo.trim().length >= 2 && !buscando
              ? `Nada encontrado para "${termo.trim()}".`
              : "Nenhuma tela com esse nome."}
          </li>
        ) : (
          opcoes.map((opcao, posicao) => (
            <LinhaDaOpcao
              key={opcao.tipo === "tela" ? opcao.item.id : opcao.resultado.href}
              opcao={opcao}
              destacada={posicao === indice}
              aoPassar={() => setDestacado(posicao)}
              aoClicar={() => abrir(opcao)}
            />
          ))
        )}
      </ul>

      <div className="text-muted-foreground flex items-center gap-3 border-t px-3 py-2 text-xs">
        <span className="flex items-center gap-1">
          <Tecla>↑</Tecla>
          <Tecla>↓</Tecla> andar
        </span>
        <span className="flex items-center gap-1">
          <Tecla>
            <CornerDownLeft className="size-3" aria-hidden />
          </Tecla>
          abrir
        </span>
        <span className="flex items-center gap-1">
          <Tecla>Esc</Tecla> fechar
        </span>
      </div>
    </div>
  );
}

function LinhaDaOpcao({
  opcao,
  destacada,
  aoPassar,
  aoClicar,
}: {
  opcao: Opcao;
  destacada: boolean;
  aoPassar: () => void;
  aoClicar: () => void;
}) {
  const Icone =
    opcao.tipo === "tela"
      ? iconesDoItem[opcao.item.id]
      : opcao.resultado.tipo === "posto"
        ? MapPin
        : User;

  return (
    <li
      role="option"
      aria-selected={destacada}
      onMouseMove={aoPassar}
      onClick={aoClicar}
      className={cn(
        "flex h-8 cursor-pointer items-center gap-2.5 rounded-md px-2",
        destacada && "bg-accent",
      )}
    >
      <Icone className="text-icone size-4 shrink-0" aria-hidden />
      <span className="truncate">
        {opcao.tipo === "tela" ? opcao.item.rotulo : opcao.resultado.rotulo}
      </span>
      <span className="text-muted-foreground ml-auto shrink-0 text-xs">
        {opcao.tipo === "tela" ? opcao.grupo : opcao.resultado.detalhe}
      </span>
    </li>
  );
}
