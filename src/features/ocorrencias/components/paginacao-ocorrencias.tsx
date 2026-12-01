import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  OCORRENCIAS_POR_PAGINA,
  hrefDasOcorrencias,
  type FiltrosDeOcorrencias,
  type PaginaDeOcorrencias,
} from "@/features/ocorrencias/types";

/** Navegacao entre paginas, com links de verdade e todos os filtros em cada um. */
export function PaginacaoOcorrencias({
  filtros,
  pagina,
  paginas,
  total,
}: Omit<PaginaDeOcorrencias, "ocorrencias"> & { filtros: FiltrosDeOcorrencias }) {
  if (total === 0) {
    return null;
  }

  const primeiro = (pagina - 1) * OCORRENCIAS_POR_PAGINA + 1;
  const ultimo = Math.min(pagina * OCORRENCIAS_POR_PAGINA, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-muted-foreground text-sm">
        {total === 1 ? "1 ocorrencia" : `Mostrando ${primeiro}–${ultimo} de ${total} ocorrencias`}
        {paginas > 1 ? ` · pagina ${pagina} de ${paginas}` : null}
      </p>

      {paginas > 1 ? (
        <div className="flex items-center gap-2">
          <Passo
            href={hrefDasOcorrencias({ ...filtros, pagina: pagina - 1 })}
            disponivel={pagina > 1}
            rotulo="Anterior"
          >
            <ChevronLeft aria-hidden />
            Anterior
          </Passo>
          <Passo
            href={hrefDasOcorrencias({ ...filtros, pagina: pagina + 1 })}
            disponivel={pagina < paginas}
            rotulo="Proxima"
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
  rotulo,
  children,
}: {
  href: string;
  disponivel: boolean;
  rotulo: string;
  children: React.ReactNode;
}) {
  if (!disponivel) {
    return (
      <Button variant="outline" size="sm" disabled aria-label={rotulo}>
        {children}
      </Button>
    );
  }

  return (
    <Button asChild variant="outline" size="sm">
      <Link href={href} aria-label={rotulo}>
        {children}
      </Link>
    </Button>
  );
}
