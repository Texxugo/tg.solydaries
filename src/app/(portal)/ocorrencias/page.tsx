import type { Metadata } from "next";
import { CalendarOff } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { exigirAcesso } from "@/features/auth/queries";
import { formatarPeriodo, hojeNoPortal, nomeDaCompetencia } from "@/features/competencias/periodo";
import { competenciaEmVigor } from "@/features/competencias/queries";
import { FiltrosOcorrencias } from "@/features/ocorrencias/components/filtros-ocorrencias";
import { PaginacaoOcorrencias } from "@/features/ocorrencias/components/paginacao-ocorrencias";
import { PainelOcorrencias } from "@/features/ocorrencias/components/painel-ocorrencias";
import { listarOcorrencias, listarPostosComOcorrencia } from "@/features/ocorrencias/queries";
import { filtrosOcorrenciasSchema } from "@/features/ocorrencias/schema";
import { AREA_OCORRENCIAS, SEM_COMPETENCIA, temFiltro } from "@/features/ocorrencias/types";
import { listarPostosAtivos } from "@/features/postos/queries";

export const metadata: Metadata = {
  title: "Ocorrencias",
  description: "Ocorrencias operacionais dos postos, com as evidencias e o memorando em Word.",
};

export default async function OcorrenciasPage({ searchParams }: PageProps<"/ocorrencias">) {
  // Repetida mesmo com o layout: layout nao roda em toda navegacao, e so exige
  // sessao, nao esta area.
  await exigirAcesso(AREA_OCORRENCIAS);

  // Busca, filtro e pagina sao entrada do usuario: passam pelo Zod antes de
  // virar consulta.
  const filtros = filtrosOcorrenciasSchema.parse(await searchParams);

  const [vigor, resultado, postosAtivos, postosDoFiltro] = await Promise.all([
    competenciaEmVigor(),
    listarOcorrencias(filtros),
    listarPostosAtivos(),
    listarPostosComOcorrencia(),
  ]);

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8 px-6 py-10">
      <header className="space-y-1">
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
          Ocorrencias
          {vigor ? (
            <Badge variant="secondary">{nomeDaCompetencia(vigor.competencia.dataFim)}</Badge>
          ) : null}
        </h1>
        {vigor ? (
          <p className="text-muted-foreground text-sm">
            Periodo de {formatarPeriodo(vigor.competencia.dataInicio, vigor.competencia.dataFim)}.
          </p>
        ) : null}
      </header>

      {vigor ? (
        <div className="space-y-6">
          {resultado.total > 0 || temFiltro(filtros) ? (
            <FiltrosOcorrencias filtros={filtros} postos={postosDoFiltro} />
          ) : null}

          <PainelOcorrencias
            ocorrencias={resultado.ocorrencias}
            filtrado={temFiltro(filtros)}
            postos={postosAtivos}
            periodo={{ inicio: vigor.competencia.dataInicio, fim: vigor.competencia.dataFim }}
            dataPadrao={dataPadrao(vigor.competencia.dataInicio, vigor.competencia.dataFim)}
          />

          <PaginacaoOcorrencias
            filtros={filtros}
            pagina={resultado.pagina}
            paginas={resultado.paginas}
            total={resultado.total}
          />
        </div>
      ) : (
        <Alert>
          <CalendarOff aria-hidden />
          <AlertTitle>Sem competencia aberta</AlertTitle>
          <AlertDescription>{SEM_COMPETENCIA}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

/**
 * O dia que o modal ja abre preenchido: hoje, preso ao periodo. `hoje` vem do
 * servidor (`hojeNoPortal()`), pelo mesmo motivo do registro de extras.
 */
function dataPadrao(inicio: string, fim: string) {
  const hoje = hojeNoPortal();

  if (hoje < inicio) {
    return inicio;
  }

  return hoje > fim ? fim : hoje;
}
