import type { Metadata } from "next";
import { z } from "zod";

import { exigirAcesso } from "@/features/auth/queries";
import { ehDataValida, hojeNoPortal } from "@/features/competencias/periodo";
import { BarraDosEfetivos } from "@/features/efetivos/components/barra-dos-efetivos";
import { DiaDoPostoNaTela } from "@/features/efetivos/components/dia-do-posto";
import { PostosDoDia } from "@/features/efetivos/components/postos-do-dia";
import {
  listarLocaisDoPosto,
  listarPostosDoDia,
  listarPostosDoLancamento,
  listarTiposDoLancamento,
  obterDiaDoPosto,
} from "@/features/efetivos/queries";
import { AREA_EFETIVOS, FILTROS_DOS_POSTOS } from "@/features/efetivos/types";

export const metadata: Metadata = {
  title: "Efetivos",
  description: "O efetivo de cada posto no dia.",
};

export default async function EfetivosPage({ searchParams }: PageProps<"/efetivos">) {
  // Repetida mesmo com o layout: layout nao roda em toda navegacao, e so exige
  // sessao, nao esta area.
  await exigirAcesso(AREA_EFETIVOS);

  // Data, posto e filtro vem da URL e sao entrada do usuario: data torta e
  // "hoje", posto torto (ou desativado) e "nenhum", filtro torto e "todos".
  const parametros = await searchParams;
  const hoje = hojeNoPortal();
  const dataPedida = typeof parametros.data === "string" ? parametros.data : "";
  const data = ehDataValida(dataPedida) ? dataPedida : hoje;
  const postoPedido = z.uuid().safeParse(parametros.posto).data ?? null;
  const filtro = z.enum(FILTROS_DOS_POSTOS).safeParse(parametros.filtro).data ?? null;

  const [postosAtivos, postosDoDia] = await Promise.all([
    listarPostosDoLancamento(),
    listarPostosDoDia(data),
  ]);
  const posto = postosAtivos.find((item) => item.id === postoPedido) ?? null;

  const [dia, locais] = posto
    ? await Promise.all([obterDiaDoPosto(data, posto.id), listarLocaisDoPosto(posto.id)])
    : [null, []];

  // Os ativos, mais o de algum lancamento do dia que tenha sido desativado
  // depois: a correcao daquela linha precisa encontra-lo na lista.
  const tipos = dia
    ? await listarTiposDoLancamento(
        dia.lancamentos.flatMap((lancamento) =>
          lancamento.excecao ? [lancamento.excecao.tipoId] : [],
        ),
      )
    : [];

  return (
    <div className="flex min-h-0 flex-1">
      <BarraDosEfetivos
        data={data}
        hoje={hoje}
        postoId={posto?.id ?? null}
        filtro={filtro}
        postos={postosAtivos}
        trilha={posto ? [posto.codigo] : undefined}
      />

      <aside className="flex w-[300px] shrink-0 flex-col border-r">
        <PostosDoDia postos={postosDoDia} data={data} postoId={posto?.id ?? null} filtro={filtro} />
      </aside>

      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[920px] px-6 pt-8 pb-16">
          {posto && dia ? (
            <DiaDoPostoNaTela
              key={`${data}|${posto.id}`}
              posto={posto}
              data={data}
              hoje={hoje}
              dia={dia}
              postos={postosAtivos}
              locais={locais}
              tipos={tipos}
            />
          ) : (
            <p className="text-muted-foreground pt-16 text-center text-sm">
              Escolha um posto na lista.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
