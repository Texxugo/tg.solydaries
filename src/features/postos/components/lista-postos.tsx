import { MapPinOff, SearchX } from "lucide-react";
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
import { ROTA_POSTOS, type PostoDaLista } from "@/features/postos/types";
import { nomeParaExibir } from "@/lib/nome";

/**
 * A lista de postos: uma linha por posto, e a linha e o clique. O responsavel
 * fica em ambar quando trava as mensagens do grupo (sem telefone, desativado),
 * e a ultima coluna conta as funcoes sem escala — as que nascem em branco na
 * grade.
 */
export function ListaPostos({
  postos,
  busca,
  hrefLimpar,
}: {
  postos: PostoDaLista[];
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
            Limpar filtros
          </Link>
        }
      />
    ) : (
      <EstadoVazio
        icone={MapPinOff}
        titulo="Nenhum posto aqui"
        acao={
          <Link href={`${ROTA_POSTOS}/novo`} className="text-primary hover:underline">
            Novo posto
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
          <TableHead>Nome</TableHead>
          <TableHead>Empresa</TableHead>
          <TableHead>Funções</TableHead>
          <TableHead>Responsável</TableHead>
          <TableHead className="text-right">Grupo</TableHead>
          <TableHead>
            <span className="sr-only">Funções sem escala</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {postos.map((posto) => {
          const href = `${ROTA_POSTOS}/${posto.id}`;

          return (
            <LinhaClicavel key={posto.id} href={href}>
              <TableCell className="font-mono">
                <Link href={href} className="hover:underline">
                  {posto.codigo}
                </Link>
              </TableCell>
              <TableCell className="max-w-64">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium">{posto.nome}</span>
                  {posto.ativo ? null : <ChipSituacao tom="neutro">Inativo</ChipSituacao>}
                </span>
              </TableCell>
              <TableCell className="text-muted-foreground max-w-48 truncate">
                {posto.empresaNome ? nomeParaExibir(posto.empresaNome) : "—"}
              </TableCell>
              <TableCell className="max-w-72 truncate" title={posto.funcoes.join(", ")}>
                {posto.funcoes.length === 0 ? (
                  <span className="text-muted-foreground">—</span>
                ) : (
                  <>
                    <span className="tabular-nums">{posto.funcoes.length}</span>
                    <span className="text-muted-foreground"> · {posto.funcoes.join(", ")}</span>
                  </>
                )}
              </TableCell>
              <TableCell className="max-w-56 truncate">
                {posto.responsavel ? (
                  <Responsavel responsavel={posto.responsavel} />
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {posto.grupo > 0 ? posto.grupo : <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell className="text-aviso text-right whitespace-nowrap">
                {posto.semEscala > 0 ? `${posto.semEscala} sem escala` : null}
              </TableCell>
            </LinhaClicavel>
          );
        })}
      </TableBody>
    </Table>
  );
}

function Responsavel({ responsavel }: { responsavel: NonNullable<PostoDaLista["responsavel"]> }) {
  const nome = nomeParaExibir(responsavel.nome);

  if (!responsavel.ativo) {
    return <span className="text-aviso">{nome} · desativado</span>;
  }

  if (!responsavel.telefone) {
    return <span className="text-aviso">{nome} · sem telefone</span>;
  }

  return nome;
}
