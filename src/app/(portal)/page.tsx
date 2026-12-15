import { CircleCheck, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { podeAcessar } from "@/features/acessos/areas";
import { exigirUsuario } from "@/features/auth/queries";
import {
  diaAnterior,
  diaDaSemana,
  formatarData,
  hojeNoPortal,
} from "@/features/competencias/periodo";
import { competenciaEmVigor } from "@/features/competencias/queries";
import { listarGruposNaoCadastrados } from "@/features/efetivos/coleta/queries";
import { obterPainelDoDia } from "@/features/efetivos/queries";
import {
  andamentoDaEscala,
  andamentoDosApontamentos,
  contarSemEscala,
  resumoDaRevisao,
} from "@/features/inicio/queries";
import {
  janelaApurada,
  listarPendencias,
  listarResponsaveisComPendencias,
} from "@/features/ponto/queries";
import { contarSinalizadosPendentes } from "@/features/sinalizacoes/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Início" };

type Cartao = {
  id: string;
  titulo: string;
  href: string;
  numero: number;
  /** O que o numero conta, ao lado dele. */
  unidade: string;
  detalhe?: string;
  tom?: "perigo" | "aviso";
};

/** Uma leitura so quando a area esta liberada; sem ela, `null` e o cartao some. */
function se<T>(liberado: boolean, leitura: () => Promise<T>): Promise<T | null> {
  return liberado ? leitura() : Promise.resolve(null);
}

const diasEntre = (inicio: string, fim: string) =>
  Math.round((Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86_400_000);

/**
 * O Inicio e o painel do que precisa de atencao hoje, e nao uma lista de
 * areas: o menu ja navega. Um cartao por fila, so das areas de quem abre, cada
 * um levando a fila. Fila zerada fica no lugar com "Em dia" — sumir com o
 * cartao seria indistinguivel de uma leitura que falhou.
 */
export default async function Inicio() {
  const usuario = await exigirUsuario();
  const pode = (area: Parameters<typeof podeAcessar>[1]) => podeAcessar(usuario, area);
  const hoje = hojeNoPortal();
  const vigor = await competenciaEmVigor();
  const competencia = vigor?.competencia ?? null;

  const [
    painelDoDia,
    revisao,
    pendencias,
    responsaveis,
    sinalizados,
    semEscala,
    gruposNovos,
    apontamentos,
    janela,
    escala,
  ] = await Promise.all([
    se(pode("efetivos"), () => obterPainelDoDia(hoje)),
    se(pode("efetivos"), resumoDaRevisao),
    se(pode("ponto"), () =>
      listarPendencias({
        busca: "",
        empresaId: null,
        tratativa: null,
        gravidade: null,
        tipo: null,
        pagina: 1,
      }),
    ),
    se(pode("ponto"), listarResponsaveisComPendencias),
    se(pode("sinalizacoes"), contarSinalizadosPendentes),
    se(pode("funcionarios"), contarSemEscala),
    se(pode("efetivos"), () => listarGruposNaoCadastrados(false)),
    se(pode("apontamentos") && competencia !== null, () => andamentoDosApontamentos(competencia!)),
    se(competencia !== null, () => janelaApurada(competencia!)),
    se(pode("preenchimento") && competencia !== null, () =>
      andamentoDaEscala(competencia!, diaAnterior(hoje)),
    ),
  ]);

  const cartoes: Cartao[] = [];

  if (painelDoDia) {
    const faltas = painelDoDia.faltasSemCobertura.length;
    const conflitos = painelDoDia.conflitos.length;
    const extras = [
      faltas ? `${faltas} ${faltas === 1 ? "falta sem cobertura" : "faltas sem cobertura"}` : null,
      conflitos ? `${conflitos} ${conflitos === 1 ? "conflito" : "conflitos"}` : null,
    ].filter(Boolean);

    cartoes.push({
      id: "efetivo",
      titulo: "Efetivo de hoje",
      href: `/efetivos?data=${hoje}`,
      numero: painelDoDia.postosSemEfetivo.length,
      unidade:
        painelDoDia.postosSemEfetivo.length === 1 ? "posto sem efetivo" : "postos sem efetivo",
      detalhe: extras.join(" · ") || undefined,
      tom: faltas || conflitos ? "aviso" : undefined,
    });
  }

  if (revisao) {
    cartoes.push({
      id: "revisao",
      titulo: "Revisão do efetivo",
      href: "/efetivos/revisao",
      numero: revisao.total,
      unidade: revisao.total === 1 ? "relatório a confirmar" : "relatórios a confirmar",
      detalhe: revisao.maisAntigo ? `o mais antigo de ${diaEMes(revisao.maisAntigo)}` : undefined,
    });
  }

  if (pendencias) {
    const { resumo } = pendencias;
    const extras = [
      resumo.impeditivas ? `${resumo.impeditivas} impeditivas` : null,
      resumo.prazosVencidos
        ? `${resumo.prazosVencidos} ${resumo.prazosVencidos === 1 ? "prazo vencido" : "prazos vencidos"}`
        : null,
    ].filter(Boolean);

    cartoes.push({
      id: "pendencias",
      titulo: "Pendências do ponto",
      href: "/ponto/pendencias",
      numero: resumo.abertas,
      unidade: resumo.abertas === 1 ? "aberta" : "abertas",
      detalhe: extras.join(" · ") || undefined,
      tom: resumo.prazosVencidos ? "perigo" : resumo.impeditivas ? "aviso" : undefined,
    });
  }

  if (responsaveis) {
    const comEnvio = responsaveis.responsaveis.filter((linha) => linha.aEnviar > 0);
    const ocorrencias = comEnvio.reduce((soma, linha) => soma + linha.aEnviar, 0);

    cartoes.push({
      id: "envio",
      titulo: "Envio aos responsáveis",
      href: "/ponto/pendencias/responsaveis",
      numero: comEnvio.length,
      unidade: comEnvio.length === 1 ? "responsável a avisar" : "responsáveis a avisar",
      detalhe: ocorrencias
        ? `${ocorrencias} ${ocorrencias === 1 ? "ocorrência não enviada" : "ocorrências não enviadas"}`
        : undefined,
    });
  }

  if (sinalizados !== null) {
    cartoes.push({
      id: "sinalizados",
      titulo: "Dias sinalizados",
      href: "/sinalizacoes",
      numero: sinalizados,
      unidade: sinalizados === 1 ? "não resolvido" : "não resolvidos",
    });
  }

  if (semEscala !== null) {
    cartoes.push({
      id: "sem-escala",
      titulo: "Sem escala",
      href: "/funcionarios?pendentes=1",
      numero: semEscala,
      unidade: semEscala === 1 ? "funcionário" : "funcionários",
    });
  }

  if (gruposNovos) {
    cartoes.push({
      id: "grupos",
      titulo: "Grupos novos",
      href: "/efetivos/grupos",
      numero: gruposNovos.grupos.length,
      unidade: gruposNovos.grupos.length === 1 ? "grupo sem cadastro" : "grupos sem cadastro",
    });
  }

  if (apontamentos) {
    cartoes.push({
      id: "apontamentos",
      titulo: "Apontamentos",
      href: "/apontamentos?status=pendentes",
      numero: apontamentos.pendentes,
      unidade: "sem apontamento",
      detalhe: `${apontamentos.apontados} feitos`,
    });
  }

  const diaDaCompetencia = competencia
    ? {
        dia: Math.min(
          diasEntre(competencia.dataInicio, hoje) + 1,
          diasEntre(competencia.dataInicio, competencia.dataFim) + 1,
        ),
        total: diasEntre(competencia.dataInicio, competencia.dataFim) + 1,
      }
    : null;
  const diasSemCarga = janela ? diasEntre(janela.fim, diaAnterior(hoje)) : null;

  return (
    <div className="mx-auto w-full max-w-[1120px] space-y-7 px-6 py-6">
      {/* A faixa do dia: e ela que diz se os numeros de baixo estao em dia. */}
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-foreground text-base font-semibold">
          {diaDaSemana(hoje)}, {formatarData(hoje)}
        </span>
        {diaDaCompetencia ? (
          <span>
            dia {diaDaCompetencia.dia} de {diaDaCompetencia.total} da competência
          </span>
        ) : (
          <span className="text-destructive">Nenhuma competência aberta</span>
        )}
        {competencia ? (
          janela ? (
            <span className={cn(diasSemCarga !== null && diasSemCarga > 1 && "text-aviso")}>
              ponto importado até {diaEMes(janela.fim)}
              {diasSemCarga !== null && diasSemCarga > 1 ? ` · ${diasSemCarga} dias sem carga` : ""}
            </span>
          ) : (
            <span className="text-aviso">nenhum ponto importado nesta competência</span>
          )
        ) : null}
      </div>

      {cartoes.length === 0 ? (
        <div className="text-muted-foreground flex flex-col items-center gap-2 py-16 text-center">
          <Lock className="text-icone size-5" aria-hidden />
          Nenhuma área liberada ainda. Peça a um administrador do portal.
        </div>
      ) : (
        <section className="space-y-2.5">
          <h2 className="text-muted-foreground font-semibold">Precisa de atenção</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {cartoes.map((cartao) => (
              <CartaoDaFila key={cartao.id} cartao={cartao} />
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        {painelDoDia || responsaveis ? (
          <section className="space-y-2.5">
            <h2 className="text-muted-foreground font-semibold">Hoje</h2>
            <div className="divide-y rounded-[10px] border">
              {painelDoDia ? (
                <>
                  <ListaDoDia
                    titulo="Postos sem efetivo"
                    vazio="Todos os postos têm efetivo lançado."
                    linhas={painelDoDia.postosSemEfetivo.map((posto) => ({
                      chave: posto.id,
                      texto: `${posto.codigo} · ${posto.nome}`,
                      acao: "Lançar",
                      href: `/efetivos?data=${hoje}&posto=${posto.id}`,
                    }))}
                  />
                  <ListaDoDia
                    titulo="Faltas sem cobertura e conflitos"
                    vazio="Nenhuma falta descoberta nem conflito hoje."
                    linhas={[
                      ...painelDoDia.faltasSemCobertura.map((falta, posicao) => ({
                        chave: `f${posicao}`,
                        texto: `${falta.nome} · ${falta.posto}`,
                        detalhe: `faltou ${falta.entrada}–${falta.saida}`,
                        tom: "perigo" as const,
                        acao: "Abrir",
                        href: `/efetivos?data=${hoje}&posto=${falta.postoId}`,
                      })),
                      ...painelDoDia.conflitos.map((conflito, posicao) => ({
                        chave: `c${posicao}`,
                        texto: conflito.nome,
                        detalhe: conflito.descricao,
                        tom: "aviso" as const,
                        acao: "Abrir",
                        href: `/efetivos?data=${hoje}`,
                      })),
                    ]}
                  />
                </>
              ) : null}
              {responsaveis ? (
                <ListaDoDia
                  titulo="Prazos vencidos dos responsáveis"
                  vazio="Nenhum prazo de retorno vencido."
                  linhas={responsaveis.responsaveis
                    .filter((linha) => linha.prazosVencidos > 0)
                    .map((linha) => ({
                      chave: linha.id,
                      texto: linha.nome,
                      detalhe: `${linha.prazosVencidos} ${linha.prazosVencidos === 1 ? "prazo vencido" : "prazos vencidos"}`,
                      tom: "perigo" as const,
                      acao: "Ver",
                      href: "/ponto/pendencias/responsaveis",
                    }))}
                />
              ) : null}
            </div>
          </section>
        ) : (
          <div />
        )}

        {competencia ? (
          <section className="space-y-2.5">
            <h2 className="text-muted-foreground font-semibold">Andamento da competência</h2>
            <div className="space-y-4 rounded-[10px] border p-4">
              <Andamento
                rotulo="Ponto importado"
                valor={janela ? diasEntre(competencia.dataInicio, janela.fim) + 1 : 0}
                total={diaDaCompetencia?.total ?? 0}
                unidade="dias"
              />
              {escala ? (
                <Andamento
                  rotulo="Escala preenchida até ontem"
                  valor={escala.preenchidos}
                  total={escala.esperados}
                  unidade="dias"
                />
              ) : null}
              {apontamentos ? (
                <Andamento
                  rotulo="Apontamentos"
                  valor={apontamentos.apontados}
                  total={apontamentos.apontados + apontamentos.pendentes}
                  unidade="feitos"
                />
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}

function CartaoDaFila({ cartao }: { cartao: Cartao }) {
  const emDia = cartao.numero === 0;

  return (
    <Link
      href={cartao.href}
      className="hover:bg-accent/50 flex min-h-[104px] flex-col gap-1 rounded-[10px] border p-3.5 transition-colors"
    >
      <span className="text-muted-foreground">{cartao.titulo}</span>
      {emDia ? (
        <span className="text-muted-foreground mt-auto flex items-center gap-1.5">
          <CircleCheck className="text-ok size-4" aria-hidden />
          Em dia
        </span>
      ) : (
        <>
          <span className="mt-auto flex items-baseline gap-1.5">
            <span
              className={cn(
                "text-2xl font-semibold tabular-nums",
                cartao.tom === "perigo" && "text-destructive",
              )}
            >
              {cartao.numero}
            </span>
            <span className="text-muted-foreground">{cartao.unidade}</span>
          </span>
          {cartao.detalhe ? (
            <span
              className={cn(
                "text-xs",
                cartao.tom === "perigo"
                  ? "text-destructive"
                  : cartao.tom === "aviso"
                    ? "text-aviso"
                    : "text-muted-foreground",
              )}
            >
              {cartao.detalhe}
            </span>
          ) : null}
        </>
      )}
    </Link>
  );
}

type LinhaDaLista = {
  chave: string;
  texto: string;
  detalhe?: string;
  tom?: "perigo" | "aviso";
  acao: string;
  href: string;
};

/** No maximo oito linhas: o resto esta na fila, a um clique. */
function ListaDoDia({
  titulo,
  vazio,
  linhas,
}: {
  titulo: string;
  vazio: string;
  linhas: LinhaDaLista[];
}) {
  const visiveis = linhas.slice(0, 8);

  return (
    <div className="px-4 py-3">
      <div className="mb-1.5 flex items-center gap-2 font-medium">
        {titulo}
        {linhas.length > 0 ? (
          <span className="text-muted-foreground font-normal tabular-nums">{linhas.length}</span>
        ) : null}
      </div>
      {visiveis.length === 0 ? (
        <p className="text-muted-foreground">{vazio}</p>
      ) : (
        <ul>
          {visiveis.map((linha) => (
            <li key={linha.chave} className="flex h-8 items-center gap-2">
              {linha.tom ? (
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    linha.tom === "perigo" ? "bg-destructive" : "bg-aviso",
                  )}
                  aria-hidden
                />
              ) : null}
              <span className="truncate">{linha.texto}</span>
              {linha.detalhe ? (
                <span className="text-muted-foreground truncate">{linha.detalhe}</span>
              ) : null}
              <Link
                href={linha.href}
                className="text-muted-foreground hover:text-foreground ml-auto shrink-0 hover:underline"
              >
                {linha.acao}
              </Link>
            </li>
          ))}
          {linhas.length > visiveis.length ? (
            <li className="text-muted-foreground pt-1 text-xs">
              e mais {linhas.length - visiveis.length}
            </li>
          ) : null}
        </ul>
      )}
    </div>
  );
}

function Andamento({
  rotulo,
  valor,
  total,
  unidade,
}: {
  rotulo: string;
  valor: number;
  total: number;
  unidade: string;
}) {
  const fracao = total > 0 ? Math.min(valor / total, 1) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span>{rotulo}</span>
        <span className="text-muted-foreground tabular-nums">
          {valor} de {total} {unidade}
        </span>
      </div>
      <div className="bg-muted h-1.5 overflow-hidden rounded-full">
        <div className="bg-primary h-full rounded-full" style={{ width: `${fracao * 100}%` }} />
      </div>
    </div>
  );
}

/** "2026-12-14" -> "14/12". */
function diaEMes(data: string) {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}
