import type { Metadata } from "next";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { exigirAcesso } from "@/features/auth/queries";
import { AbrirCompetencia } from "@/features/competencias/components/abrir-competencia";
import { ListaCompetencias } from "@/features/competencias/components/lista-competencias";
import { diaSeguinte, nomeDaCompetencia } from "@/features/competencias/periodo";
import { competenciaEmVigor, listarCompetencias } from "@/features/competencias/queries";

export const metadata: Metadata = {
  title: "Competências",
  description: "Períodos do portal: a competência aberta e as anteriores.",
};

export default async function CompetenciasPage() {
  // Repetida mesmo com a guarda no layout de `(portal)`: layout nao roda em toda
  // navegacao — e o layout so exige sessao, nao esta area. A DAL e memoizada,
  // entao nao custa consulta extra.
  await exigirAcesso("competencias");

  const [competencias, vigor] = await Promise.all([listarCompetencias(), competenciaEmVigor()]);

  const aberta = competencias.find((competencia) => competencia.status === "aberta") ?? null;
  // A lista ja vem da mais recente para a mais antiga: a primeira e a que
  // terminou por ultimo, e a proxima competencia comeca no dia seguinte.
  const ultima = competencias[0] ?? null;

  return (
    <div className="flex flex-col">
      <BarraDaPagina
        contagem={competencias.length || undefined}
        acoes={
          <AbrirCompetencia
            sugestaoInicio={ultima ? diaSeguinte(ultima.dataFim) : undefined}
            aberta={aberta ? nomeDaCompetencia(aberta.dataFim) : null}
          />
        }
      />

      <ListaCompetencias
        competencias={competencias}
        idEmVigor={vigor?.competencia.id ?? null}
        idEmConsulta={vigor?.temporaria ? vigor.competencia.id : null}
      />
    </div>
  );
}
