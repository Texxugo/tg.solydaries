import { MapPinOff, SearchX } from "lucide-react";
import Link from "next/link";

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
import type { PostoDaGrade } from "@/features/postos/types";
import { ROTA_PREENCHIMENTO } from "@/features/preenchimento/types";
import { nomeParaExibir } from "@/lib/nome";

/**
 * Os postos que a grade pode abrir, uma linha por posto: as funcoes, quantas
 * pessoas estao escaladas e quanto do mes ja esta preenchido ate ontem. A linha
 * e o clique.
 *
 * Os "dias a decidir" nao estao aqui de proposito: eles saem do preenchimento
 * automatico, que le a grade inteira de cada posto — e a leitura cara do
 * modulo. Ficam na faixa azul da grade de cada posto e na tela Efetivo e ponto.
 */
export function ListaPostosDaGrade({
  postos,
  progresso,
  busca,
  hrefLimpar,
}: {
  postos: readonly PostoDaGrade[];
  progresso: Map<string, { preenchidos: number; total: number }>;
  busca: string;
  hrefLimpar: string;
}) {
  if (postos.length === 0) {
    return busca ? (
      <EstadoVazio
        icone={SearchX}
        titulo="Nenhum posto encontrado"
        motivo={`Nada casa com "${busca}" no código, no nome ou nas funções.`}
        acao={
          <Link href={hrefLimpar} className="text-primary hover:underline">
            Limpar busca
          </Link>
        }
      />
    ) : (
      <EstadoVazio
        icone={MapPinOff}
        titulo="Nenhum posto com função ativa"
        motivo="A grade desenha as funções do posto."
        acao={
          <Link href="/postos" className="text-primary hover:underline">
            Abrir Postos
          </Link>
        }
      />
    );
  }

  return (
    <Table containerClassName={ROLAGEM_DA_TABELA}>
      <TableHeader className={CABECALHO_FIXO}>
        <TableRow>
          <TableHead className="w-24">Código</TableHead>
          <TableHead>Posto</TableHead>
          <TableHead>Funções</TableHead>
          <TableHead className="text-right">Pessoas</TableHead>
          <TableHead className="w-64">Mês preenchido</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {postos.map((posto) => {
          const href = `${ROTA_PREENCHIMENTO}/${posto.id}`;
          const doPosto = progresso.get(posto.id) ?? null;

          return (
            <LinhaClicavel key={posto.id} href={href}>
              <TableCell className="font-mono">
                <Link href={href} className="hover:underline">
                  {posto.codigo}
                </Link>
              </TableCell>
              <TableCell className="max-w-64 truncate font-medium">
                {nomeParaExibir(posto.nome)}
              </TableCell>
              <TableCell
                className="max-w-80 truncate"
                title={posto.funcoes.map((funcao) => funcao.nome).join(", ")}
              >
                <span className="tabular-nums">{posto.funcoes.length}</span>
                <span className="text-muted-foreground">
                  {" "}
                  ·{" "}
                  {posto.funcoes
                    .map((funcao) =>
                      funcao.rotuloDoCiclo ? `${funcao.nome} ${funcao.rotuloDoCiclo}` : funcao.nome,
                    )
                    .join(", ")}
                </span>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {posto.pessoas > 0 ? (
                  posto.pessoas
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell>
                <Progresso progresso={doPosto} />
              </TableCell>
            </LinhaClicavel>
          );
        })}
      </TableBody>
    </Table>
  );
}

function Progresso({ progresso }: { progresso: { preenchidos: number; total: number } | null }) {
  if (!progresso || progresso.total === 0) {
    return <span className="text-muted-foreground">—</span>;
  }

  const { preenchidos, total } = progresso;
  const completo = preenchidos >= total;

  return (
    <span className="flex items-center gap-3">
      <span className="bg-muted h-1.5 w-28 overflow-hidden rounded-full">
        <span
          className={completo ? "bg-ok block h-full" : "bg-primary block h-full"}
          style={{ width: `${Math.min(100, (preenchidos / total) * 100)}%` }}
        />
      </span>
      <span className="text-muted-foreground tabular-nums">
        {preenchidos} de {total}
      </span>
    </span>
  );
}
