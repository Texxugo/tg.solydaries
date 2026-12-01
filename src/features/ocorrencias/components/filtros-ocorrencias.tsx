import { Search, X } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import {
  ROTA_OCORRENCIAS,
  temFiltro,
  type FiltrosDeOcorrencias,
} from "@/features/ocorrencias/types";
import type { PostoParaEscolha } from "@/features/postos/types";

/**
 * Busca e filtro de posto. `<form method="get">`, como em movimentacoes: o
 * recorte mora na URL, sobrevive ao recarregar, se compartilha e funciona sem
 * JavaScript. A pagina nao viaja no formulario — filtrar de novo volta para a
 * primeira.
 */
export function FiltrosOcorrencias({
  filtros,
  postos,
}: {
  filtros: FiltrosDeOcorrencias;
  /** Os postos com ocorrencia na competencia. */
  postos: readonly PostoParaEscolha[];
}) {
  return (
    <form method="get" action={ROTA_OCORRENCIAS} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_16rem]">
        <div className="space-y-2">
          <Label htmlFor="busca">Buscar</Label>
          <Input
            id="busca"
            name="busca"
            type="search"
            defaultValue={filtros.busca}
            placeholder="Assunto, descricao, posto ou data"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="filtro-posto">Posto</Label>
          <NativeSelect id="filtro-posto" name="posto" defaultValue={filtros.postoId ?? ""}>
            <option value="">Todos</option>
            {postos.map((posto) => (
              <option key={posto.id} value={posto.id}>
                {posto.codigo} · {posto.nome}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="secondary">
          <Search aria-hidden />
          Filtrar
        </Button>

        {temFiltro(filtros) ? (
          <Button asChild variant="ghost">
            <Link href={ROTA_OCORRENCIAS}>
              <X aria-hidden />
              Limpar filtros
            </Link>
          </Button>
        ) : null}
      </div>
    </form>
  );
}
