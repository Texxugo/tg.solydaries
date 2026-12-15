import { CalendarOff, SearchX } from "lucide-react";
import Link from "next/link";

import { ChipSituacao } from "@/components/chip-situacao";
import { EstadoVazio } from "@/components/estado-vazio";
import { CABECALHO_FIXO, ROLAGEM_DA_TABELA } from "@/components/lista/faixa-da-lista";
import { LinhaClicavel } from "@/components/lista/linha-clicavel";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { jornadaLiquidaEmMinutos, rotuloDoCiclo } from "@/features/escalas/jornada";
import { ROTA_ESCALAS, type EscalaResumo } from "@/features/escalas/types";
import { formatarHoras } from "@/lib/horas";

import { FaixaDoCiclo } from "./faixa-do-ciclo";

/**
 * A lista de escalas: uma linha por escala, e a linha e o clique. "Vira o dia"
 * nao aparece — o horario ja mostra a saida antes da entrada.
 */
export function ListaEscalas({
  escalas,
  busca,
  hrefLimpar,
}: {
  escalas: EscalaResumo[];
  busca: string;
  hrefLimpar: string;
}) {
  if (escalas.length === 0) {
    return busca ? (
      <EstadoVazio
        icone={SearchX}
        titulo="Nenhuma escala encontrada"
        motivo={`Nada casa com "${busca}" no nome, na descrição ou no ciclo.`}
        acao={
          <Link href={hrefLimpar} className="text-primary hover:underline">
            Limpar filtros
          </Link>
        }
      />
    ) : (
      <EstadoVazio
        icone={CalendarOff}
        titulo="Nenhuma escala aqui"
        acao={
          <Link href={`${ROTA_ESCALAS}/nova`} className="text-primary hover:underline">
            Nova escala
          </Link>
        }
      />
    );
  }

  return (
    <Table containerClassName={ROLAGEM_DA_TABELA}>
      <TableHeader className={CABECALHO_FIXO}>
        <TableRow>
          <TableHead>Escala</TableHead>
          <TableHead>Horário</TableHead>
          <TableHead>Ciclo</TableHead>
          <TableHead className="text-right">Jornada</TableHead>
          <TableHead className="text-right">Intervalo</TableHead>
          <TableHead className="text-right">Marcações</TableHead>
          <TableHead className="text-right">Em uso</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {escalas.map((escala) => (
          <LinhaClicavel key={escala.id} href={`${ROTA_ESCALAS}/${escala.id}`}>
            <TableCell className="max-w-96">
              <div className="flex min-w-0 items-center gap-2">
                <Link
                  href={`${ROTA_ESCALAS}/${escala.id}`}
                  className="shrink-0 font-medium hover:underline"
                >
                  {escala.nome}
                </Link>
                {escala.descricao ? (
                  <span className="text-muted-foreground truncate">{escala.descricao}</span>
                ) : null}
                {escala.ativa ? null : <ChipSituacao tom="neutro">Inativa</ChipSituacao>}
              </div>
            </TableCell>
            <TableCell className="tabular-nums">
              {escala.entrada} – {escala.saida}
            </TableCell>
            <TableCell>
              <span className="flex items-center gap-2">
                <span className="w-14 tabular-nums">{rotuloDoCiclo(escala)}</span>
                <FaixaDoCiclo ciclo={escala} />
                {escala.excecoes.length > 0 ? (
                  <span className="text-muted-foreground text-xs">
                    {escala.excecoes.length}{" "}
                    {escala.excecoes.length === 1 ? "ajustado" : "ajustados"}
                  </span>
                ) : null}
              </span>
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatarHoras(
                jornadaLiquidaEmMinutos(escala.entrada, escala.saida, escala.intrajornadaMinutos),
              )}
            </TableCell>
            <TableCell className="text-muted-foreground text-right tabular-nums">
              {escala.intrajornadaMinutos > 0 ? formatarHoras(escala.intrajornadaMinutos) : "—"}
            </TableCell>
            <TableCell className="text-right tabular-nums">{escala.marcacoesEsperadas}</TableCell>
            <TableCell className="text-right tabular-nums">
              {escala.emUso > 0 ? escala.emUso : <span className="text-muted-foreground">—</span>}
            </TableCell>
          </LinhaClicavel>
        ))}
      </TableBody>
    </Table>
  );
}
