"use client";

import { ChevronLeft, ChevronRight, GripVertical, Info, MoreHorizontal, Plus } from "lucide-react";
import Link from "next/link";
import {
  Fragment,
  memo,
  useActionState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { BarraDaPagina } from "@/components/barra-da-pagina";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

import { diaDaSemana, formatarData } from "@/features/competencias/periodo";
import { classesDaCor } from "@/features/eventos/cores";
import type { EventoDaGrade } from "@/features/eventos/types";
import type { BlocoDaGrade } from "@/features/postos/types";
import {
  anotarSinalizacao,
  limparDia,
  marcarSinalizacao,
  reordenarLinhas,
  salvarDia,
} from "@/features/preenchimento/actions";
import { ROTULO_DA_PENDENCIA } from "@/features/preenchimento/automatico";
import {
  useArrasteDeLinhas,
  type AoReordenar,
} from "@/features/preenchimento/components/arraste-de-linhas";
import { IncluirPessoa } from "@/features/preenchimento/components/incluir-pessoa";
import { LegendaEventos } from "@/features/preenchimento/components/legenda-eventos";
import { PainelDaPessoa } from "@/features/preenchimento/components/painel-da-pessoa";
import { PainelDoDia } from "@/features/preenchimento/components/painel-do-dia";
import { PreencherVariosDias } from "@/features/preenchimento/components/preencher-varios-dias";
import { chaveDaCelula, diaDoMes, ehFimDeSemana } from "@/features/preenchimento/grade";
import { aplicarOrdem } from "@/features/preenchimento/ordem";
import { dentroDoPeriodo, descreverPeriodo } from "@/features/preenchimento/previsto";
import {
  celulaParaSinal,
  rotuloDoSinal,
  sinalDoDia,
  type JanelaDoRelogio,
  type RelogioDoDia,
  type SinalDoRelogio,
} from "@/features/preenchimento/relogio";
import {
  ROTA_EFETIVO_E_PONTO,
  ROTA_PREENCHIMENTO,
  estadoInicialDia,
  type CelulaDaGrade,
  type DiaState,
  type FreelancerDisponivel,
  type GradeDoPosto,
  type LinhaDaGrade,
  type PendenciaDoAutomatico,
  type PessoaDisponivel,
  type SinalizacaoDaGrade,
  type SinalizacaoState,
} from "@/features/preenchimento/types";
import { nomeParaExibir } from "@/lib/nome";
import { cn } from "@/lib/utils";

/** Um posto vizinho na lista, para o ‹ › da barra. */
type PostoVizinho = { id: string; codigo: string } | null;

/** Um dia da faixa "a decidir": a linha, a data e o porque. */
type DiaADecidir = { linha: LinhaDaGrade; data: string; motivo: string; conflito: boolean };

/**
 * A grade do posto: uma coluna por dia da competencia, duas faixas por pessoa,
 * e as funcoes separadas por uma faixa dentro da **mesma** tabela.
 *
 * As duas faixas nao sao a mesma coisa:
 *
 * - **Previsto** e derivado das vigencias da funcao (o contrato do posto) e da
 *   turma que a linha segue. Nao se digita nem se grava: muda em Postos de
 *   trabalho, e o mes inteiro sai recalculado.
 * - **Realizado** e o que aconteceu, e se preenche clicando no dia — o modal
 *   abre com tudo o que aquele dia precisa dizer.
 *
 * **A gravacao mora aqui, e nao no modal.** Sao duas razoes, e as duas
 * importam:
 *
 * - a celula muda **na hora**, antes de o servidor responder. O que o dia passa
 *   a dizer ja e sabido no clique — esperar o roundtrip para desenha-lo e o que
 *   fazia cada dia preenchido custar trezentos milissegundos de tela parada;
 * - o conteudo do modal remonta no mesmo gesto (e pode ser fechado ou trocar de
 *   dia antes da resposta). Se o `useActionState` morasse dentro dele, a
 *   resposta se perderia junto.
 *
 * **E por isso que a grade guarda o que gravou nesta sessao.** Nao ha
 * `refresh()` na gravacao de um dia (ver `DiaState`): a action responde o que
 * mudou, e este componente e quem junta isso ao que veio do servidor. A camada
 * e descartada assim que uma leitura nova chega — ai o servidor ja sabe de
 * tudo, e continuar sobrepondo esconderia o que outra pessoa tenha mudado.
 */
export function GradePosto({
  grade: gradeLida,
  eventos,
  blocos,
  hoje,
  diaInicial,
  competenciaId,
  vizinhos,
  disponiveis,
  freelancers,
  pendencias,
}: {
  competenciaId: string;
  /** O posto anterior e o seguinte na lista, para andar de grade em grade. */
  vizinhos: { anterior: PostoVizinho; seguinte: PostoVizinho };
  /** Quem pode entrar pelo "+ Incluir pessoa" de cada faixa. */
  disponiveis: readonly PessoaDisponivel[];
  freelancers: readonly FreelancerDisponivel[];
  /** O que o preenchimento automatico deixou de fora neste posto. */
  pendencias: readonly PendenciaDoAutomatico[];
  grade: GradeDoPosto;
  eventos: readonly EventoDaGrade[];
  blocos: readonly BlocoDaGrade[];
  /** `YYYY-MM-DD` do servidor: onde o intervalo de "preencher varios dias" termina. */
  hoje: string;
  /**
   * O dia que a tela abre ja aberto (`?dia=` na URL) — o "Abrir na grade" dos
   * dias sinalizados. Dia que nao esta nesta grade e ignorado.
   */
  diaInicial?: { linhaId: string; data: string } | null;
}) {
  const [aberta, setAberta] = useState<{ linha: LinhaDaGrade; data: string } | null>(() => {
    const linha = gradeLida.grupos
      .flatMap((grupo) => grupo.linhas)
      .find((atual) => atual.id === diaInicial?.linhaId);

    return linha && diaInicial && gradeLida.dias.includes(diaInicial.data)
      ? { linha, data: diaInicial.data }
      : null;
  });
  const [estado, gravar] = useActionState(salvarDia, estadoInicialDia);
  const [estadoLimpar, apagar] = useActionState(limparDia, estadoInicialDia);

  /** O que foi gravado nesta sessao, por cima do que veio do servidor. */
  const [celulas, setCelulas] = useState<CelulasDaSessao>({});

  /** As marcas do "!" mudadas nesta sessao, pelo mesmo motivo das celulas. */
  const [sinais, setSinais] = useState<SinaisDaSessao>({});

  /** As funcoes reordenadas nesta sessao: os ids das linhas, de cima para baixo. */
  const [ordens, setOrdens] = useState<Record<string, string[]>>({});

  /**
   * O que a celula dizia antes de cada gravacao em andamento.
   *
   * Fica num `ref`, e nao em estado: nada nele e desenhado. Existe para o caso
   * de o servidor recusar — a celula volta ao que estava.
   *
   * Cada entrada sai quando a resposta dela chega, entao o mapa nao cresce: nao
   * ha o que limpar quando uma leitura nova descarta a camada abaixo.
   */
  const pendentes = useRef<Record<string, Pendente>>({});

  /**
   * Leitura nova do servidor descarta a camada da sessao.
   *
   * `gradeLida` so muda de identidade quando um `refresh()` de outra action (trocar
   * a turma, incluir alguem) traz a rota redesenhada — e essa leitura ja inclui
   * os dias gravados aqui. Continuar sobrepondo esconderia o que outra pessoa
   * tenha mudado no meio tempo. Estado ajustado no render, e nao efeito: mesmo
   * arranjo do modulo que abre sozinho no menu lateral.
   */
  const [gradeAnterior, setGradeAnterior] = useState(gradeLida);

  if (gradeLida !== gradeAnterior) {
    setGradeAnterior(gradeLida);
    setCelulas({});
    setSinais({});
    setOrdens({});
  }

  /**
   * A grade como a tela a mostra: a lida, com as linhas arrastadas no lugar
   * novo. Tudo abaixo usa esta — a fila "a decidir" segue a ordem que se ve.
   * As linhas sao os mesmos objetos, e sem arraste a grade e a propria lida.
   */
  const grade = useMemo(
    () =>
      Object.keys(ordens).length === 0
        ? gradeLida
        : {
            ...gradeLida,
            grupos: gradeLida.grupos.map((grupo) =>
              ordens[grupo.funcaoId]
                ? { ...grupo, linhas: aplicarOrdem(grupo.linhas, ordens[grupo.funcaoId]) }
                : grupo,
            ),
          },
    [gradeLida, ordens],
  );

  /**
   * O que fazer com a resposta da action — a mesma para gravar e para apagar.
   *
   * Sucesso confirma o que a tela ja desenhou. Recusa devolve a celula ao que
   * estava e vira aviso: o modal
   * pode ja estar em outro dia (ou fechado), entao nao ha campo garantido em
   * que pendurar o erro. Se ele continua no mesmo dia, volta junto com a celula.
   */
  function responder(resposta: DiaState) {
    const { chave } = resposta;

    if (!chave) {
      return;
    }

    const pendente = pendentes.current[chave];

    delete pendentes.current[chave];

    if (resposta.status === "error") {
      toast.error(mensagemDoErro(resposta.mensagem, resposta.erros));

      if (pendente) {
        setCelulas((atual) => ({ ...atual, [chave]: pendente.anterior }));
      }

      return;
    }

    toast.success(resposta.mensagem);
  }

  useRespostaDoDia(estado, responder);
  useRespostaDoDia(estadoLimpar, responder);

  /**
   * Desenha o dia antes de mandar grava-lo, guardando o que estava la.
   *
   * O modal nao precisa saber de chave nenhuma: ele conhece a celula que montou,
   * e o dia aberto e sempre este.
   */
  function aplicar(nova: CelulaDaGrade | null) {
    if (!aberta) {
      return;
    }

    const chave = chaveDaCelula(aberta.linha.id, aberta.data);

    pendentes.current[chave] = { anterior: celulaAtual(aberta.linha, aberta.data, celulas) };
    setCelulas((atual) => ({ ...atual, [chave]: nova }));
  }

  /**
   * O "!" do dia aberto: a marca muda na grade no clique, e a resposta confirma
   * o estado que ela passou a ter (ou o desfaz, com o aviso).
   *
   * Tirar a marca de um dia ja resolvido nao acontece: o modal so oferece
   * reabrir. Por isso o "antes" basta para desfazer a recusa.
   */
  function sinalizar(proximo: boolean) {
    if (!aberta) {
      return;
    }

    const { linha, data } = aberta;
    const anterior = sinalAtual(chaveDaCelula(linha.id, data), grade, sinais);

    mudarMarca(
      linha.id,
      data,
      proximo ? { estado: "pendente", observacao: anterior?.observacao ?? null } : null,
      () => marcarSinalizacao(linha.id, data, proximo),
      proximo ? "Dia sinalizado." : "Sinalizacao retirada.",
    );
  }

  /** A observacao do dia aberto — o que conferir. Mesmo arranjo do "!". */
  function anotar(observacao: string) {
    if (!aberta) {
      return;
    }

    const { linha, data } = aberta;
    const anterior = sinalAtual(chaveDaCelula(linha.id, data), grade, sinais);

    if (!anterior) {
      return;
    }

    mudarMarca(
      linha.id,
      data,
      { ...anterior, observacao: observacao.trim() || null },
      () => anotarSinalizacao(linha.id, data, observacao),
      "Observacao gravada.",
    );
  }

  /**
   * Desenha a marca nova na hora, chama a action e confirma (ou desfaz, com o
   * aviso) quando ela responde. Sem `refresh()`, como as gravacoes do dia.
   */
  function mudarMarca(
    linhaId: string,
    data: string,
    otimista: SinalizacaoDaGrade | null,
    gravarMarca: () => Promise<SinalizacaoState>,
    aviso: string,
  ) {
    const chave = chaveDaCelula(linhaId, data);
    const anterior = sinalAtual(chave, grade, sinais);
    const desfazer = () => setSinais((atual) => ({ ...atual, [chave]: anterior }));

    setSinais((atual) => ({ ...atual, [chave]: otimista }));

    gravarMarca().then(
      (resposta) => {
        if (!resposta.ok) {
          toast.error(resposta.mensagem);
          desfazer();
          return;
        }

        setSinais((atual) => ({ ...atual, [chave]: resposta.sinalizacao }));
        toast.success(aviso);
      },
      () => {
        toast.error("Nao foi possivel gravar a marca do dia. Tente de novo.");
        desfazer();
      },
    );
  }

  /**
   * Estavel de proposito: e ela que a tabela recebe, e uma funcao nova a cada
   * render derrubaria o `memo` que impede as seiscentas celulas de redesenharem
   * so porque um dia abriu.
   */
  const abrir = useCallback((linha: LinhaDaGrade, data: string) => setAberta({ linha, data }), []);

  /**
   * A linha solta em outro lugar: a ordem muda na hora, e a recusa a devolve ao
   * que era. Estavel como `abrir`, porque a tabela memoizada a recebe.
   *
   * O sucesso repoe a ordem se uma leitura nova a descartou no meio tempo: essa
   * leitura pode ter sido feita antes de a gravacao chegar ao banco.
   */
  const reordenar = useCallback<AoReordenar>((funcaoId, ids, antes) => {
    const desfazer = (mensagem: string) => {
      toast.error(mensagem);
      setOrdens((atual) => (atual[funcaoId] === ids ? { ...atual, [funcaoId]: antes } : atual));
    };

    setOrdens((atual) => ({ ...atual, [funcaoId]: ids }));

    reordenarLinhas(funcaoId, ids).then(
      (resposta) =>
        resposta.ok
          ? setOrdens((atual) => (funcaoId in atual ? atual : { ...atual, [funcaoId]: ids }))
          : desfazer(resposta.mensagem),
      () => desfazer("Não foi possível gravar a ordem. Tente de novo."),
    );
  }, []);

  /** A pessoa aberta pelo nome, e a funcao do "+ Incluir pessoa". */
  const [pessoaAberta, setPessoaAberta] = useState<string | null>(null);
  const [incluirEm, setIncluirEm] = useState<string | null>(null);
  const abrirPessoa = useCallback((linhaId: string) => setPessoaAberta(linhaId), []);
  const incluir = useCallback((funcaoId: string) => setIncluirEm(funcaoId), []);
  const grupoDaPessoa = grade.grupos.find((grupo) =>
    grupo.linhas.some((linha) => linha.id === pessoaAberta),
  );
  const linhaDaPessoa = grupoDaPessoa?.linhas.find((linha) => linha.id === pessoaAberta);
  const grupoDaInclusao = grade.grupos.find((grupo) => grupo.funcaoId === incluirEm) ?? null;

  /*
    A fila do que pede decisao, recalculada a cada render com a camada da
    sessao: preencher o dia o tira da fila no mesmo clique. Entram o dia em
    branco que o preenchimento automatico nao marcou (com o motivo), o dia em
    branco com batida e o dia que contradiz o relogio. Em ordem de data, e na
    ordem da grade dentro do dia.
  */
  const fila = filaADecidir(grade, celulas, eventos, pendencias);
  const naFila = aberta
    ? fila.findIndex((item) => item.linha.id === aberta.linha.id && item.data === aberta.data)
    : -1;
  const conflitos = fila.filter((item) => item.conflito).length;

  function abrirDaFila(item: DiaADecidir | undefined) {
    if (item) {
      setAberta({ linha: item.linha, data: item.data });
    }
  }

  /** O proximo da fila depois do dia aberto, mesmo que ele ja tenha saido dela. */
  function proximoDaFila() {
    if (!aberta) {
      return fila[0];
    }

    const atual = chaveDeOrdem(grade, aberta.linha.id, aberta.data);

    return fila.find((item) => chaveDeOrdem(grade, item.linha.id, item.data) > atual);
  }

  /** As setas do modal: outro dia da mesma linha, sem fechar e reabrir. */
  const posicao = aberta ? grade.dias.indexOf(aberta.data) : -1;

  const dia = aberta
    ? {
        linhaId: aberta.linha.id,
        pessoaNome: aberta.linha.nome,
        data: aberta.data,
        // As setas param na ponta do periodo da linha: o dia seguinte de quem
        // saiu no dia 4 nao e dele.
        diaAnterior:
          posicao > 0 && dentroDoPeriodo(grade.dias[posicao - 1], aberta.linha.periodo)
            ? grade.dias[posicao - 1]
            : null,
        diaSeguinte:
          posicao >= 0 &&
          posicao + 1 < grade.dias.length &&
          dentroDoPeriodo(grade.dias[posicao + 1], aberta.linha.periodo)
            ? grade.dias[posicao + 1]
            : null,
        previsto: aberta.linha.previsto[aberta.data] ?? null,
        celula: celulaAtual(aberta.linha, aberta.data, celulas),
        relogio: relogioDoDia(grade.janelaDoRelogio, aberta.linha, aberta.data),
        // So para o dia aberto: e a lista de onde a TE escolhe o dia trabalhado,
        // e montar isso para as seiscentas celulas seria trabalho jogado fora.
        outrosDias: grade.dias
          .filter((data) => data !== aberta.data)
          .map((data) => ({
            data,
            previsto: aberta.linha.previsto[data] ?? null,
            celula: celulaAtual(aberta.linha, data, celulas),
            relogio: relogioDoDia(grade.janelaDoRelogio, aberta.linha, data),
          })),
        trocaQueTrabalhou: trocaQueTrabalhou(aberta.linha, aberta.data, grade.dias, celulas),
        sinalizacao: sinalAtual(chaveDaCelula(aberta.linha.id, aberta.data), grade, sinais),
      }
    : null;

  const proximo = aberta && naFila >= 0 ? proximoDaFila() : undefined;

  return (
    <div className="space-y-3">
      <BarraDaPagina
        trilha={[grade.posto.codigo]}
        acoes={
          <div className="flex items-center gap-1">
            <Vizinho posto={vizinhos.anterior} rotulo="Posto anterior">
              <ChevronLeft aria-hidden />
            </Vizinho>
            <Vizinho posto={vizinhos.seguinte} rotulo="Posto seguinte">
              <ChevronRight aria-hidden />
            </Vizinho>
            <PreencherVariosDias
              postoId={grade.posto.id}
              grupos={grade.grupos}
              dias={grade.dias}
              eventos={eventos}
              hoje={hoje}
              jaPreenchido={(linha, data) =>
                celulaAtual(linha, data, celulas) !== null ||
                trocaQueTrabalhou(linha, data, grade.dias, celulas) !== null
              }
            />
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="ghost" size="sm">
                  <Info aria-hidden />
                  Legenda
                </Button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-[420px] space-y-3 p-3">
                <LegendaEventos eventos={eventos} />
                <div className="space-y-1 border-t pt-3">
                  <LegendaDoRelogio janela={grade.janelaDoRelogio} />
                  <LegendaDaIntrajornada />
                  <LegendaDaSinalizacao />
                  <p className="text-muted-foreground text-sm">
                    <span className="underline decoration-2 underline-offset-2">Sublinhado</span>:
                    difere do previsto.
                  </p>
                </div>
              </PopoverContent>
            </Popover>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Mais ações">
                  <MoreHorizontal aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <Link href={`/postos/${grade.posto.id}`}>
                    Abrir o posto (funções e vigências)
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={ROTA_EFETIVO_E_PONTO}>Efetivo e ponto…</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        }
      />

      {/* Sempre desenhada, com a mesma altura: se sumisse ao resolver o ultimo
          dia, a grade inteira subiria debaixo do mouse. */}
      <div
        className={cn(
          "flex h-12 items-center gap-3 rounded-md border px-4 text-sm",
          fila.length > 0 && "border-primary/20 bg-primary/5",
        )}
      >
        {fila.length > 0 ? (
          <>
            <span className="truncate font-medium">
              {fila.length - conflitos > 0
                ? `${fila.length - conflitos} ${fila.length - conflitos === 1 ? "dia" : "dias"} a decidir`
                : null}
              {fila.length - conflitos > 0 && conflitos > 0 ? " · " : null}
              {conflitos > 0 ? (
                <span className="text-aviso">
                  {conflitos} {conflitos === 1 ? "conflito" : "conflitos"} com o relógio
                </span>
              ) : null}
            </span>
            <Button size="sm" className="ml-auto" onClick={() => abrirDaFila(fila[0])}>
              Começar →
            </Button>
          </>
        ) : (
          <span className="text-muted-foreground truncate">Em dia: nenhum dia a decidir.</span>
        )}
      </div>

      <TabelaDaGrade
        grade={grade}
        celulas={celulas}
        sinais={sinais}
        eventos={eventos}
        aoAbrir={abrir}
        aoAbrirPessoa={abrirPessoa}
        aoIncluir={incluir}
        aoReordenar={reordenar}
      />

      <p className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span>P previsto · R realizado</span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-1.5 rounded-full bg-sky-500" />
          batida com o dia em branco
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="size-1.5 rounded-full bg-amber-500" />
          contradiz o relógio
        </span>
        <span>
          Clique no nome para a turma, a sigla e o período da pessoa; arraste-o (ou Alt+↑ ↓) para
          mudar a ordem. Hachurado: fora do período da linha.
        </span>
      </p>

      <PainelDaPessoa
        aberta={
          linhaDaPessoa && grupoDaPessoa ? { linha: linhaDaPessoa, grupo: grupoDaPessoa } : null
        }
        aoFechar={() => setPessoaAberta(null)}
        competenciaId={competenciaId}
        dias={grade.dias}
        hoje={hoje}
        eventosDeTrabalho={eventos.filter((evento) => evento.natureza === "trabalho")}
      />

      <Sheet
        open={grupoDaInclusao !== null}
        onOpenChange={(proximo) => (proximo ? null : setIncluirEm(null))}
      >
        <SheetContent className="w-[440px] gap-0 sm:max-w-[440px]">
          <SheetHeader className="border-b">
            <SheetTitle>Incluir pessoa</SheetTitle>
            <SheetDescription>
              {grade.posto.codigo} · {grupoDaInclusao?.funcaoNome}
            </SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-4">
            {grupoDaInclusao ? (
              <IncluirPessoa
                competenciaId={competenciaId}
                periodo={{ inicio: grade.dias[0], fim: grade.dias[grade.dias.length - 1] }}
                funcoes={[
                  {
                    id: grupoDaInclusao.funcaoId,
                    nome: grupoDaInclusao.funcaoNome,
                    vagas: grupoDaInclusao.linhas
                      .filter((linha) => linha.semEfetivo && linha.periodo.fim === null)
                      .map((linha) => ({
                        id: linha.id,
                        descricao: [
                          linha.nome,
                          linha.turma === "contraescala" ? "contraescala" : null,
                          descreverPeriodo(linha.periodo),
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      })),
                  },
                ]}
                disponiveis={disponiveis}
                freelancers={freelancers}
              />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>

      <PainelDoDia
        fila={
          naFila >= 0
            ? {
                posicao: naFila + 1,
                total: fila.length,
                motivo: fila[naFila].motivo,
                aoProximo: proximo ? () => abrirDaFila(proximo) : null,
              }
            : null
        }
        aoFechar={() => setAberta(null)}
        aoTrocarDeDia={(data) =>
          setAberta((atual) => (atual ? { linha: atual.linha, data } : atual))
        }
        dia={dia}
        eventos={eventos}
        blocos={blocos}
        gravar={gravar}
        apagar={apagar}
        aplicar={aplicar}
        aoSinalizar={sinalizar}
        aoAnotar={anotar}
      />
    </div>
  );
}

/**
 * A tabela em si — memoizada, e essa e a razao de ela ser um componente.
 *
 * Abrir e fechar o modal mexe em estado que **so** o modal usa, e sem o `memo`
 * cada clique redesenhava as seiscentas e vinte celulas junto: medido em
 * desenvolvimento, 87ms de tarefa longa por abertura, contra 0 numa grade
 * pequena. As props que sobraram sao exatamente as que a tabela desenha, entao
 * a comparacao rasa do `memo` basta — desde que `aoAbrir` seja estavel.
 */
const TabelaDaGrade = memo(function TabelaDaGrade({
  grade,
  celulas,
  sinais,
  eventos,
  aoAbrir,
  aoAbrirPessoa,
  aoIncluir,
  aoReordenar,
}: {
  grade: GradeDoPosto;
  celulas: CelulasDaSessao;
  sinais: SinaisDaSessao;
  eventos: readonly EventoDaGrade[];
  aoAbrir: (linha: LinhaDaGrade, data: string) => void;
  aoAbrirPessoa: (linhaId: string) => void;
  aoIncluir: (funcaoId: string) => void;
  aoReordenar: AoReordenar;
}) {
  const { tabela, traco, etiqueta, aviso, aoApertar, aoTeclarNoNome, foiArraste } =
    useArrasteDeLinhas(aoReordenar);

  return (
    <>
      {/* A tabela rola dentro do proprio container: com trinta e uma colunas o
          documento inteiro rolaria na horizontal, e a coluna do nome sairia da
          tela junto. Mas so rola quando nao cabe: com `table-fixed` e
          `w-full`, as colunas dos dias dividem a largura que sobra do nome e
          da faixa, e o `minWidth` (36px por dia) e o ponto em que a rolagem
          comeca. Largura fixa por dia sobrava numa tela e rolava na outra. */}
      <div className="overflow-x-auto rounded-lg border">
        <table
          ref={tabela}
          className="w-full table-fixed border-separate border-spacing-0 text-xs"
          style={{
            minWidth: `calc(13rem + 1.5rem + ${grade.dias.length} * ${LARGURA_MINIMA_DO_DIA})`,
          }}
        >
          <thead>
            <tr>
              <th
                rowSpan={2}
                scope="col"
                className="bg-muted sticky left-0 z-20 w-52 min-w-52 border-r border-b p-2 text-left font-medium"
              >
                Pessoa
              </th>
              <th
                rowSpan={2}
                scope="col"
                className="bg-muted sticky left-52 z-20 w-6 border-r border-b px-1 py-2 font-medium"
              >
                <span className="sr-only">Faixa</span>
              </th>
              {grade.dias.map((data) => (
                <th
                  key={data}
                  scope="col"
                  className={cn(
                    "text-muted-foreground border-b px-1 pt-1 text-center font-normal",
                    ehFimDeSemana(data) && "bg-muted/60",
                  )}
                >
                  {diaDaSemana(data)}
                </th>
              ))}
            </tr>
            <tr>
              {grade.dias.map((data) => (
                <th
                  key={data}
                  scope="col"
                  className={cn(
                    "border-b px-1 pb-1 text-center font-medium",
                    ehFimDeSemana(data) && "bg-muted/60",
                  )}
                >
                  {diaDoMes(data)}
                </th>
              ))}
            </tr>
          </thead>
          {/* Um `tbody` por linha da escala (as duas faixas da pessoa): e a
              unidade que se arrasta, e o que o arraste mede para saber onde
              soltar. */}
          {grade.grupos.map((grupo) => (
            <Fragment key={grupo.funcaoId}>
              <tbody>
                {/* A funcao vira uma faixa dentro da mesma tabela, e nao uma
                    tabela propria: as colunas dos dias precisam continuar
                    alinhadas de cima a baixo para a escala do posto se ler
                    inteira. */}
                <tr>
                  <th
                    colSpan={grade.dias.length + 2}
                    scope="colgroup"
                    className="bg-muted/70 border-y p-0 text-left text-xs font-medium"
                  >
                    {/* Quem gruda e o **conteudo**, e nao a celula: com `colSpan`
                        a celula ocupa a largura inteira da tabela, e prende-la em
                        `left-0` nao segura nada — o nome da funcao sairia pela
                        esquerda ao rolar ate o dia 20. */}
                    <span className="sticky left-0 flex w-fit items-baseline gap-2 px-2 py-1.5 whitespace-nowrap">
                      {grupo.funcaoNome}
                      {grupo.rotuloDoCiclo ? (
                        <span className="text-muted-foreground font-normal">
                          {grupo.rotuloDoCiclo}
                        </span>
                      ) : (
                        <span className="text-destructive font-normal">sem vigência definida</span>
                      )}
                    </span>
                  </th>
                </tr>
              </tbody>

              {grupo.linhas.map((linha) => {
                const arraste = {
                  funcaoId: grupo.funcaoId,
                  linhaId: linha.id,
                  nome: linha.semEfetivo ? linha.nome : nomeParaExibir(linha.nome),
                };

                return (
                  <tbody
                    key={linha.id}
                    data-linha={linha.id}
                    data-funcao={grupo.funcaoId}
                    className="transition-opacity data-arrastando:opacity-40"
                  >
                    <tr>
                      <th
                        rowSpan={2}
                        scope="row"
                        className="bg-card sticky left-0 z-10 w-52 min-w-52 border-r border-b p-0 text-left align-top font-normal"
                      >
                        <button
                          type="button"
                          onClick={() => (foiArraste() ? null : aoAbrirPessoa(linha.id))}
                          onPointerDown={(evento) => aoApertar(evento, arraste)}
                          onKeyDown={(evento) => aoTeclarNoNome(evento, arraste)}
                          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                          className="hover:text-primary focus-visible:ring-ring group relative block h-[4.5rem] w-full cursor-pointer overflow-hidden py-2 pr-2 pl-4 text-left outline-none select-none focus-visible:ring-2 focus-visible:ring-inset"
                          title={tituloDaPessoa(linha)}
                        >
                          <GripVertical
                            aria-hidden
                            className="text-icone absolute top-1/2 left-0.5 size-3 -translate-y-1/2 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                          />
                          <CabecalhoDaPessoa linha={linha} />
                        </button>
                      </th>
                      <td
                        className="bg-card text-muted-foreground sticky left-52 z-10 border-r border-b px-1 text-center"
                        title="Previsto — vem das vigencias da funcao"
                      >
                        P
                      </td>
                      {grade.dias.map((data) => {
                        const previsto = linha.previsto[data];

                        if (!dentroDoPeriodo(data, linha.periodo)) {
                          return (
                            <td
                              key={data}
                              className="fora-do-periodo border-b p-0"
                              aria-label="Fora do período"
                            />
                          );
                        }

                        return (
                          <td
                            key={data}
                            className={cn(
                              "border-b p-0 text-center",
                              ehFimDeSemana(data) && "bg-muted/40",
                            )}
                          >
                            {/* Somente leitura: o previsto muda pelas vigencias
                                da funcao, e nao celula a celula. Cinza, e nao a
                                cor do evento: a cor fica so no realizado, que e
                                o que se preenche, e as duas faixas deixam de se
                                confundir. Em token, para acompanhar o tema. */}
                            <span
                              className={cn(
                                "block h-9 overflow-hidden px-0.5 font-mono leading-9",
                                previsto && "bg-muted text-foreground",
                                siglaLonga(previsto?.eventoCodigo),
                              )}
                              title={
                                previsto?.entrada
                                  ? `${previsto.entrada}-${previsto.saida}`
                                  : undefined
                              }
                            >
                              {previsto?.eventoCodigo ?? ""}
                            </span>
                          </td>
                        );
                      })}
                    </tr>

                    <tr>
                      <td
                        className="bg-card text-muted-foreground sticky left-52 z-10 border-r border-b px-1 text-center"
                        title="Realizado — clique no dia para preencher"
                      >
                        R
                      </td>
                      {grade.dias.map((data) => {
                        const celula = celulaAtual(linha, data, celulas);
                        const troca = trocaQueTrabalhou(linha, data, grade.dias, celulas);
                        // Com a celula **atual**: o sinal some no mesmo clique
                        // que preenche o dia, sem esperar leitura nova. O dia
                        // trabalhado de uma TE diz trabalho, mesmo sem celula.
                        const sinal = sinalDaCelula(linha, data, grade, celula, troca, eventos);
                        const sinalizado =
                          sinalAtual(chaveDaCelula(linha.id, data), grade, sinais)?.estado ===
                          "pendente";
                        const diferente =
                          celula?.eventoCodigo &&
                          celula.eventoCodigo !== linha.previsto[data]?.eventoCodigo;

                        // Fora do periodo da linha o dia e de outra linha (a
                        // vaga encerrada, quem chegou depois): hachurado e sem
                        // clique, para nao se preencher por engano.
                        if (!dentroDoPeriodo(data, linha.periodo)) {
                          return (
                            <td
                              key={data}
                              className="fora-do-periodo border-b p-0"
                              title={`Fora do período desta linha (${descreverPeriodo(linha.periodo)})`}
                            />
                          );
                        }

                        return (
                          <td
                            key={data}
                            className={cn("border-b p-0", ehFimDeSemana(data) && "bg-muted/40")}
                          >
                            <button
                              type="button"
                              onClick={() => aoAbrir(linha, data)}
                              // O dia inteiro e o alvo do clique, e nao um
                              // icone dentro dele: a celula tem uns 40px e
                              // mirar um ponto nela seria pior que digitar.
                              className={cn(
                                "focus-visible:ring-ring hover:bg-accent relative block h-9 w-full cursor-pointer overflow-hidden px-0.5 text-center font-mono leading-9 outline-none focus-visible:ring-2 focus-visible:ring-inset",
                                celula?.eventoCor && classesDaCor(celula.eventoCor),
                                siglaLonga(celula?.eventoCodigo ?? troca?.eventoCodigo),
                                // O que difere do previsto e o que quem
                                // confere procura: sublinhado, e nao mais uma
                                // cor, para nao brigar com a do evento.
                                diferente && "underline decoration-2 underline-offset-2",
                              )}
                              title={tituloDaCelula(celula, sinal, troca, sinalizado)}
                            >
                              {celula?.eventoCodigo ??
                                (troca ? (
                                  // A sigla da TE em contorno: o dia nao tem
                                  // celula propria, e e a TE que o conta.
                                  <span className="rounded-sm border border-dashed border-current px-0.5">
                                    {troca.eventoCodigo}
                                  </span>
                                ) : (
                                  <span className="text-muted-foreground/40">+</span>
                                ))}
                              <MarcaDoRelogio sinal={sinal} />
                              {celula?.intrajornada ? <MarcaDaIntrajornada /> : null}
                              {sinalizado ? <MarcaDaSinalizacao /> : null}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  </tbody>
                );
              })}

              <tbody>
                <tr>
                  <td colSpan={grade.dias.length + 2} className="border-b p-0">
                    <span className="sticky left-0 block w-fit px-1 py-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        className="text-muted-foreground"
                        onClick={() => aoIncluir(grupo.funcaoId)}
                      >
                        <Plus aria-hidden />
                        {grupo.linhas.length === 0
                          ? `Ninguém em ${grupo.funcaoNome} — incluir pessoa`
                          : `Incluir pessoa em ${grupo.funcaoNome}`}
                      </Button>
                    </span>
                  </td>
                </tr>
              </tbody>
            </Fragment>
          ))}
        </table>
      </div>

      {/* O arraste: o traco de onde a linha vai cair, o nome junto do ponteiro e
          o que o leitor de tela ouve. Mexidos direto pelo gesto, fora do React. */}
      <div
        ref={traco}
        hidden
        aria-hidden
        className="bg-primary pointer-events-none fixed z-40 h-0.5 rounded-full"
      />
      <div
        ref={etiqueta}
        hidden
        aria-hidden
        className="bg-popover text-popover-foreground pointer-events-none fixed z-50 max-w-60 truncate rounded-md border px-2 py-1 text-xs font-medium shadow-md"
      />
      <div ref={aviso} aria-live="polite" className="sr-only" />
    </>
  );
});

/**
 * O sinal do relogio de um dia, com a celula atual: o mesmo para a tabela e
 * para a fila "a decidir".
 */
function sinalDaCelula(
  linha: LinhaDaGrade,
  data: string,
  grade: GradeDoPosto,
  celula: CelulaDaGrade | null,
  troca: CelulaDaGrade | null,
  eventos: readonly EventoDaGrade[],
): SinalDoRelogio | null {
  if (!linha.batidas) {
    return null;
  }

  return sinalDoDia({
    data,
    janela: grade.janelaDoRelogio,
    batidas: linha.batidas[data] ?? [],
    // O dia trabalhado de uma TE diz trabalho, mesmo sem celula.
    celula: troca
      ? { natureza: "trabalho", temContraparte: false }
      : celula
        ? celulaParaSinal(
            eventos.find((evento) => evento.id === celula.eventoId)?.natureza ?? null,
            linha.previsto[data]?.natureza ?? null,
            celula.pessoa !== "",
          )
        : null,
  });
}

/** Ordena a fila: a data primeiro, e dentro dela a ordem das linhas na grade. */
function chaveDeOrdem(grade: GradeDoPosto, linhaId: string, data: string) {
  const posicao = grade.grupos
    .flatMap((grupo) => grupo.linhas)
    .findIndex((linha) => linha.id === linhaId);

  return `${data}|${String(posicao).padStart(4, "0")}`;
}

/**
 * Os dias que pedem decisao: o efetivo confirmado que nao virou dia sozinho
 * (com o motivo do preenchimento automatico), o dia em branco com batida e o
 * dia que contradiz o relogio. Dia ja preenchido sai da fila — menos a
 * contradicao, que e justamente um dia preenchido.
 */
function filaADecidir(
  grade: GradeDoPosto,
  celulas: CelulasDaSessao,
  eventos: readonly EventoDaGrade[],
  pendencias: readonly PendenciaDoAutomatico[],
): DiaADecidir[] {
  const itens = new Map<string, DiaADecidir>();
  const linhas = grade.grupos.flatMap((grupo) => grupo.linhas);
  const pendenciaPorChave = new Map<string, string>();

  for (const pendencia of pendencias) {
    for (const linha of linhas) {
      if (linha.nome === pendencia.pessoa) {
        pendenciaPorChave.set(
          chaveDaCelula(linha.id, pendencia.data),
          ROTULO_DA_PENDENCIA[pendencia.motivo],
        );
      }
    }
  }

  for (const linha of linhas) {
    for (const data of grade.dias) {
      if (!dentroDoPeriodo(data, linha.periodo)) {
        continue;
      }

      const celula = celulaAtual(linha, data, celulas);
      const troca = trocaQueTrabalhou(linha, data, grade.dias, celulas);
      const chave = chaveDaCelula(linha.id, data);
      const sinal = sinalDaCelula(linha, data, grade, celula, troca, eventos);
      const emBranco = !celula && !troca;

      if (sinal && sinal !== "batida_sem_registro") {
        itens.set(chave, { linha, data, motivo: rotuloDoSinal(sinal), conflito: true });
      } else if (emBranco && pendenciaPorChave.has(chave)) {
        itens.set(chave, { linha, data, motivo: pendenciaPorChave.get(chave)!, conflito: false });
      } else if (emBranco && sinal === "batida_sem_registro") {
        itens.set(chave, { linha, data, motivo: rotuloDoSinal(sinal), conflito: false });
      }
    }
  }

  return [...itens.values()].sort((a, b) =>
    chaveDeOrdem(grade, a.linha.id, a.data) < chaveDeOrdem(grade, b.linha.id, b.data) ? -1 : 1,
  );
}

/** O ‹ › da barra: o posto vizinho, ou o botao apagado nas pontas. */
function Vizinho({
  posto,
  rotulo,
  children,
}: {
  posto: PostoVizinho;
  rotulo: string;
  children: React.ReactNode;
}) {
  if (!posto) {
    return (
      <Button variant="ghost" size="icon-sm" disabled aria-label={rotulo}>
        {children}
      </Button>
    );
  }

  return (
    <Button asChild variant="ghost" size="icon-sm" aria-label={`${rotulo}: ${posto.codigo}`}>
      <Link href={`${ROTA_PREENCHIMENTO}/${posto.id}`} title={posto.codigo}>
        {children}
      </Link>
    </Button>
  );
}

/** Abaixo disso por dia a grade rola na horizontal, em vez de espremer a sigla. */
const LARGURA_MINIMA_DO_DIA = "2.25rem";

/**
 * Sigla de cinco letras ou mais (FALTA, FERIAS) sai menor e mais junta: em
 * `text-xs` ela nao cabe nos 36px minimos do dia, e numa tabela `table-fixed` a
 * coluna nao alarga para acomoda-la — o texto vazaria para o vizinho.
 */
function siglaLonga(codigo: string | null | undefined) {
  return codigo && codigo.length > 4 ? "text-[10px] tracking-tighter" : null;
}

/** O que a celula diz agora: o gravado nesta sessao, ou o que veio do servidor. */
function celulaAtual(linha: LinhaDaGrade, data: string, celulas: CelulasDaSessao) {
  const chave = chaveDaCelula(linha.id, data);

  return chave in celulas ? celulas[chave] : (linha.realizado[data] ?? null);
}

/** As celulas gravadas nesta sessao, por `chaveDaCelula()`. `null` = dia apagado. */
type CelulasDaSessao = Record<string, CelulaDaGrade | null>;

/**
 * As marcas do "!" mudadas nesta sessao, por `chaveDaCelula()`. `null` = marca
 * retirada; chave ausente = vale o que veio do servidor.
 */
type SinaisDaSessao = Record<string, SinalizacaoDaGrade | null>;

/** A marca do dia: a da sessao, se mudou aqui, ou a que veio com a grade. */
function sinalAtual(chave: string, grade: GradeDoPosto, sinais: SinaisDaSessao) {
  return chave in sinais ? sinais[chave] : (grade.sinalizacoes[chave] ?? null);
}

/** Uma gravacao em andamento: o que a celula dizia antes dela. */
type Pendente = { anterior: CelulaDaGrade | null };

/**
 * Chama `responder` uma vez por resposta da action.
 *
 * O `ref` guarda o ultimo estado **por identidade**: `useActionState` devolve um
 * objeto novo a cada resposta, entao comparar referencias basta — e impede que o
 * React, que reexecuta efeitos em desenvolvimento, mostre o mesmo aviso duas
 * vezes.
 */
function useRespostaDoDia(estado: DiaState, responder: (resposta: DiaState) => void) {
  const ultimo = useRef<DiaState | null>(null);

  useEffect(() => {
    if (estado === ultimo.current) {
      return;
    }

    ultimo.current = estado;
    responder(estado);
    // `responder` fecha sobre estado que muda a cada render; a guarda acima e
    // quem garante uma execucao por resposta, e nao a lista de dependencias.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);
}

/**
 * A celula de TE que aponta este dia como trabalhado, ou `null`.
 *
 * Varre os dias da linha a cada celula desenhada, e nao um indice montado uma
 * vez: com a camada da sessao, o indice teria de ser refeito a cada gravacao, e
 * trinta e um dias por celula cabem folgados no render da tabela memoizada.
 */
function trocaQueTrabalhou(
  linha: LinhaDaGrade,
  data: string,
  dias: readonly string[],
  celulas: CelulasDaSessao,
) {
  for (const outro of dias) {
    const celula = celulaAtual(linha, outro, celulas);

    if (celula?.dataTrabalhada === data) {
      return celula;
    }
  }

  return null;
}

/**
 * O que o relogio sabe do dia aberto — ou por que nao sabe nada.
 *
 * As tres ausencias sao ditas separadas porque pedem coisas diferentes:
 * freelancer nunca vai ter batida, competencia sem carga pede o arquivo, e dia
 * fora da janela so pede o proximo arquivo.
 */
function relogioDoDia(
  janela: JanelaDoRelogio | null,
  linha: LinhaDaGrade,
  data: string,
): RelogioDoDia {
  if (!linha.batidas) {
    return { situacao: "freelancer" };
  }

  if (!janela) {
    return { situacao: "sem_carga" };
  }

  if (data < janela.inicio || data > janela.fim) {
    return { situacao: "fora_da_janela", janela };
  }

  return { situacao: "apurado", janela, batidas: linha.batidas[data] ?? [] };
}

/**
 * O ponto no canto da celula quando a grade e o relogio discordam.
 *
 * Duas cores, porque sao dois trabalhos: **azul** e dia a preencher (houve
 * batida e o realizado esta em branco); **ambar** e contradicao (o dia diz uma
 * coisa e o relogio outra). Um ponto, e nao a cor da celula: ela ja e a do
 * evento, e o sublinhado ja e "difere do previsto" — uma terceira informacao na
 * mesma dimensao brigaria com as duas.
 */
function MarcaDoRelogio({ sinal }: { sinal: SinalDoRelogio | null }) {
  if (!sinal) {
    return null;
  }

  return (
    <>
      <span
        aria-hidden
        className={cn(
          "absolute top-0.5 right-0.5 size-1.5 rounded-full",
          sinal === "batida_sem_registro" ? "bg-sky-500" : "bg-amber-500",
        )}
      />
      <span className="sr-only">{rotuloDoSinal(sinal)}</span>
    </>
  );
}

/**
 * O dia com a intrajornada não usufruída: um triangulo no canto inferior
 * esquerdo, como o canto de comentario da planilha de origem.
 *
 * Canto, e nao cor nem sublinhado: a cor ja e a do evento, o sublinhado e
 * "difere do previsto" e o canto de cima e o ponto do relogio. Em
 * `foreground`, e nao numa cor da paleta, para aparecer sobre o fundo de
 * qualquer evento nos dois temas.
 */
function MarcaDaIntrajornada() {
  return (
    <>
      <span
        aria-hidden
        className="border-l-foreground/70 absolute bottom-0 left-0 size-0 border-t-[7px] border-l-[7px] border-t-transparent"
      />
      <span className="sr-only">Intrajornada nao usufruida</span>
    </>
  );
}

/**
 * O dia sinalizado e ainda pendente: um "!" no canto inferior direito, o unico
 * canto livre (o de cima e o ponto do relogio, o de baixo a esquerda e a
 * intrajornada). O resolvido nao aparece: ja foi conferido.
 */
function MarcaDaSinalizacao() {
  return (
    <>
      <span
        aria-hidden
        className="absolute right-0.5 bottom-0 font-sans text-[10px] leading-none font-bold text-red-600 dark:text-red-400"
      >
        !
      </span>
      <span className="sr-only">Dia sinalizado</span>
    </>
  );
}

function LegendaDaSinalizacao() {
  return (
    <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
      <span aria-hidden className="font-bold text-red-600 dark:text-red-400">
        !
      </span>
      dia sinalizado, pendente em Dias sinalizados
    </p>
  );
}

function LegendaDaIntrajornada() {
  return (
    <p className="text-muted-foreground flex items-center gap-1.5 text-sm">
      <span
        aria-hidden
        className="border-l-foreground/70 inline-block size-0 border-t-[8px] border-l-[8px] border-t-transparent"
      />
      intrajornada não usufruída
    </p>
  );
}

/** A legenda dos pontos, com o periodo que o relogio cobre. */
function LegendaDoRelogio({ janela }: { janela: JanelaDoRelogio | null }) {
  if (!janela) {
    return (
      <p className="text-muted-foreground text-sm">
        Nenhum arquivo de ponto importado nesta competência: a grade ainda não cruza os dias com o
        relógio.
      </p>
    );
  }

  return (
    <p className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      <span>
        Relógio de ponto, de {formatarData(janela.inicio)} a {formatarData(janela.fim)}:
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-2 rounded-full bg-sky-500" />
        bateu ponto e o dia está em branco
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="size-2 rounded-full bg-amber-500" />o dia e o relógio se
        contradizem
      </span>
    </p>
  );
}

function tituloDaCelula(
  celula: CelulaDaGrade | null,
  sinal: SinalDoRelogio | null,
  troca: CelulaDaGrade | null,
  sinalizado: boolean,
) {
  // O dia trabalhado de uma TE nao tem sigla propria: o titulo diz de onde ele
  // vem, e o sinal do relogio continua ao lado — ele e o que se quer conferir.
  const dia =
    troca && !celula?.eventoCodigo
      ? `Trabalhado no lugar de ${formatarData(troca.data)} (${troca.eventoCodigo ?? "troca"})`
      : rotuloDoDia(celula);

  return [dia, sinal ? rotuloDoSinal(sinal) : null, sinalizado ? "Dia sinalizado" : null]
    .filter(Boolean)
    .join(" — ");
}

/** O que o `title` da celula do realizado conta sem abrir o modal. */
function rotuloDoDia(celula: CelulaDaGrade | null) {
  if (!celula) {
    return "Sem registro — clique para preencher";
  }

  return [
    celula.eventoCodigo,
    celula.horaEntrada ? `${celula.horaEntrada}-${celula.horaSaida}` : null,
    celula.pessoaNome,
    celula.destinoNome,
    celula.extra ? "hora extra" : null,
    celula.intrajornada ? "sem intrajornada" : null,
    celula.observacao,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * O erro da gravacao numa linha so.
 *
 * Erro por campo vira texto porque o modal nao espera a resposta: quando ela
 * chega, ele pode estar em outro dia ou fechado, e o aviso precisa dizer o que
 * houve de qualquer lugar.
 */
function mensagemDoErro(mensagem: string | undefined, erros: Record<string, string[]> | undefined) {
  const doCampo = Object.values(erros ?? {}).flat();

  return doCampo.length > 0 ? doCampo.join(" · ") : (mensagem ?? "Nao foi possivel gravar o dia.");
}

/**
 * O nome e o que explica a linha, em ate tres linhas de altura fixa.
 *
 * Nada quebra: o que nao cabe e cortado com reticencias e fica inteiro no
 * `title` (`tituloDaPessoa()`). A altura da faixa e a mesma para todo mundo —
 * nome longo ou observacao nao empurram o resto da escala —, e a largura e fixa
 * porque e ela que o `left-52` da coluna P/R toma como referencia.
 */
function CabecalhoDaPessoa({ linha }: { linha: LinhaDaGrade }) {
  // Sem o ano: o periodo cabe na competencia, e a linha ganha espaco.
  const periodo = descreverPeriodo(linha.periodo)?.replaceAll(/\/\d{4}/g, "");

  return (
    <span className="block space-y-0.5">
      {linha.semEfetivo ? (
        // A vaga nao e pessoa: o nome sai em italico e ambar, com o contorno
        // tracejado de "lugar vazio", e nao como mais um nome da lista. O
        // contorno e `outline`, que nao soma altura.
        <span className="text-aviso outline-aviso/60 ml-px block w-fit max-w-full truncate rounded-sm px-1 font-medium italic outline-1 outline-dashed">
          {linha.nome}
        </span>
      ) : (
        <span className="block truncate font-medium">{nomeParaExibir(linha.nome)}</span>
      )}
      <span className="text-muted-foreground block truncate text-[11px]">
        {linha.identificacao ? <span className="font-mono">{linha.identificacao} </span> : null}
        {periodo ? <span className="text-foreground">{periodo} </span> : null}
        {linha.freelancer ? "· freelancer " : null}
        {/* So quem escreve outra sigla que nao a da funcao. */}
        {linha.eventoTrabalhoRotulo ? `· ${linha.eventoTrabalhoRotulo}` : null}
      </span>
      {linha.observacao ? (
        <span className="text-muted-foreground block truncate text-[11px] italic">
          {linha.observacao}
        </span>
      ) : null}
    </span>
  );
}

/** A linha por extenso: o que a coluna do nome corta, e o que o nome faz. */
function tituloDaPessoa(linha: LinhaDaGrade) {
  return [
    [
      linha.semEfetivo ? linha.nome : nomeParaExibir(linha.nome),
      linha.identificacao,
      linha.freelancer ? "freelancer" : null,
      linha.eventoTrabalhoRotulo,
      descreverPeriodo(linha.periodo),
    ]
      .filter(Boolean)
      .join(" · "),
    linha.observacao,
    "Clique para abrir; arraste para mudar a ordem",
  ]
    .filter(Boolean)
    .join("\n");
}
