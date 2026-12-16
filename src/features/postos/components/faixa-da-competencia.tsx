import { diaDaSemana, formatarData } from "@/features/competencias/periodo";
import type { PeriodoDaPrevia } from "@/features/postos/types";
import { diaDoMes, ehFimDeSemana } from "@/features/preenchimento/grade";
import {
  diasDaTurma,
  ordenarVigencias,
  type VigenciaDoCiclo,
} from "@/features/preenchimento/previsto";
import { cn } from "@/lib/utils";

/** Uma linha da faixa: uma turma, com as vigencias que valem para ela. */
export type TurmaDaFaixa = {
  rotulo: string;
  vigencias: readonly VigenciaDoCiclo[];
  /** A linha que esta sendo editada: desenhada no azul do destaque. */
  rascunho?: boolean;
};

/** Segunda-feira abre a semana: e antes dela que a faixa deixa um vao. */
function ehSegunda(data: string) {
  return new Date(`${data}T00:00:00Z`).getUTCDay() === 1;
}

/**
 * As turmas de uma funcao nos dias do periodo, em barrinhas: preenchida no
 * trabalho, so o contorno na folga. Sem letra — a sigla ja esta no titulo do
 * cartao —, com um vao antes de cada segunda e os numeros do fim de semana em
 * destaque, para a semana se ler de relance.
 *
 * A conta e a da grade (`diasDaTurma()`), entao o desenho e o que a faixa P vai
 * mostrar. A troca de vigencia e um traco vertical no dia em que a nova comeca.
 */
export function FaixaDaCompetencia({
  periodo,
  turmas,
}: {
  periodo: PeriodoDaPrevia;
  turmas: readonly TurmaDaFaixa[];
}) {
  return (
    <span className="block overflow-x-auto">
      <span className="inline-grid grid-cols-[auto_auto] items-center gap-x-3 gap-y-1">
        <span aria-hidden />
        <span className="flex" aria-hidden>
          {periodo.dias.map((data, indice) => (
            <span
              key={data}
              className={cn(
                "w-4 text-center text-[10px] leading-none tracking-tight tabular-nums",
                indice > 0 && ehSegunda(data) && "ml-2",
                ehFimDeSemana(data) ? "text-foreground font-medium" : "text-muted-foreground/70",
              )}
            >
              {diaDoMes(data)}
            </span>
          ))}
        </span>

        {turmas.map((turma) => (
          <LinhaDaFaixa key={turma.rotulo} periodo={periodo} turma={turma} />
        ))}
      </span>
    </span>
  );
}

function LinhaDaFaixa({ periodo, turma }: { periodo: PeriodoDaPrevia; turma: TurmaDaFaixa }) {
  const dias = diasDaTurma(ordenarVigencias(turma.vigencias), periodo.dias, periodo.primeiroDia);

  return (
    <>
      <span className="text-muted-foreground text-xs">{turma.rotulo}</span>
      <span className="flex" role="img" aria-label={`${turma.rotulo} no período`}>
        {dias.map((dia, indice) => {
          const mudou =
            indice > 0 &&
            dia.vigencia !== null &&
            dia.vigencia.id !== dias[indice - 1].vigencia?.id;
          // Vigencia sem escala escolhida (a antiga, de antes das escalas
          // cadastradas) nao preve nada: o dia sai como "sem escala".
          const comEscala = Boolean(dia.vigencia?.escala);
          const descricao = comEscala
            ? dia.jornada
              ? `trabalho, ${dia.jornada.entrada}–${dia.jornada.saida}`
              : "folga"
            : "sem escala neste dia";

          return (
            <span
              key={dia.data}
              title={`${diaDaSemana(dia.data)} ${formatarData(dia.data)}: ${descricao}${mudou ? " (escala nova a partir deste dia)" : ""}`}
              className={cn(
                "relative flex h-4 w-4 justify-center",
                indice > 0 && ehSegunda(dia.data) && "ml-2",
              )}
            >
              {mudou ? (
                <span className="bg-aviso absolute inset-y-[-2px] -left-px w-0.5 rounded-full" />
              ) : null}
              <span
                className={cn(
                  "h-4 w-3 rounded-[2px]",
                  !comEscala
                    ? "bg-muted"
                    : dia.trabalho
                      ? turma.rascunho
                        ? "bg-primary"
                        : "bg-foreground/70"
                      : turma.rascunho
                        ? "border-primary/60 border"
                        : "border-icone/60 border",
                )}
              />
            </span>
          );
        })}
      </span>
    </>
  );
}
