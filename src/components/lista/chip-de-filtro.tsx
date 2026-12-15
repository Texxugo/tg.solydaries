import { X } from "lucide-react";
import Link from "next/link";

/**
 * Um filtro ativo: `Situação  Ativas ×`. O × e um link para a mesma lista sem
 * esse filtro — quem monta o `href` e a pagina, que sabe o que tirar.
 */
export function ChipDeFiltro({
  rotulo,
  valor,
  hrefSemFiltro,
}: {
  rotulo: string;
  valor: string;
  hrefSemFiltro: string;
}) {
  return (
    <span className="bg-muted inline-flex h-6 items-center gap-1 rounded-md pr-0.5 pl-2 text-xs">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className="font-medium">{valor}</span>
      <Link
        href={hrefSemFiltro}
        scroll={false}
        replace
        className="text-icone hover:text-foreground hover:bg-accent grid size-5 place-items-center rounded"
        aria-label={`Tirar o filtro ${rotulo}`}
      >
        <X className="size-3" aria-hidden />
      </Link>
    </span>
  );
}
