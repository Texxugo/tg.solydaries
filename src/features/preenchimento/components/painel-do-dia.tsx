"use client";

import { ChevronLeft, ChevronRight, CircleAlert, Save, Trash2, Wand2 } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { diaDaSemana, formatarData } from "@/features/competencias/periodo";
import { classesDaCor } from "@/features/eventos/cores";
import { nomeParaExibir } from "@/lib/nome";
import { cn } from "@/lib/utils";
import type { EventoDaGrade } from "@/features/eventos/types";
import { formatarMinutos } from "@/features/ponto/apuracao";
import type { BlocoDaGrade } from "@/features/postos/types";
import { CampoPessoa } from "@/features/preenchimento/components/campo-pessoa";
import { chaveDaCelula } from "@/features/preenchimento/grade";
import { minutosTrabalhados, type RelogioDoDia } from "@/features/preenchimento/relogio";
import type {
  CelulaDaGrade,
  PrevistoDoDia,
  SinalizacaoDaGrade,
} from "@/features/preenchimento/types";
import { OBSERVACAO_DA_SINALIZACAO_MAX } from "@/features/preenchimento/types";

/**
 * O dia aberto: um painel lateral, a direita da grade, com tudo o que o **realizado** daquela data precisa
 * dizer — a sigla, o horario, quem cobriu, para onde a pessoa foi e o bilhete.
 *
 * Um unico painel para a grade toda, montado no nivel de cima e alimentado pela
 * celula aberta: um por celula seriam centenas de dialogos no DOM. Ele nao e
 * modal (`modal={false}`, sem fundo escurecido): a grade continua a vista e
 * clicavel, e clicar em outro dia troca o dia do painel. Clique fora nao fecha —
 * fecha o X e o Esc.
 *
 * **Ele nao grava: manda gravar.** O `useActionState` mora na grade, porque o
 * conteudo do modal e remontado no mesmo clique do "Gravar dia" (e pode ser
 * fechado ou trocado de dia antes da resposta) — o estado da action tem de
 * sobreviver a isso, e a celula tem de mudar antes de o servidor responder. O
 * que este componente faz e montar a celula que a grade vai desenhar na hora
 * (`aplicar`) e despachar o formulario.
 *
 * **Gravar nao fecha o modal.** O dia continua aberto, ja com o que foi
 * gravado, e as setas levam ao vizinho: preencher o mes nao cobra fechar e
 * reabrir a cada dia.
 *
 * **A forma do painel nao muda de um dia para o outro.** Quem preenche o mes anda
 * de dia em dia com o mouse parado sobre a sigla ou o "Gravar": um aviso a mais
 * no topo, uma frase que quebra em duas linhas ou um campo que aparece com a
 * sigla empurravam tudo para baixo. Por isso todo texto que varia tem uma linha
 * reservada e e cortado com reticencias (inteiro no `title`), e os campos que so
 * algumas siglas pedem ficam sempre no lugar, desabilitados quando nao valem.
 * Texto novo que dependa do dia precisa seguir a mesma regra.
 *
 * O previsto nao entra aqui. Ele e derivado das vigencias da funcao — muda em
 * Postos de trabalho, e nao dia a dia —, e aparece so como referencia no topo.
 */
export function PainelDoDia({
  aoFechar,
  aoTrocarDeDia,
  dia,
  eventos,
  blocos,
  gravar,
  apagar,
  aplicar,
  aoSinalizar,
  aoAnotar,
  fila,
}: {
  /**
   * O dia veio da faixa "a decidir": a posicao na fila, o porque e o proximo.
   * `null` fora da fila.
   */
  fila: { posicao: number; total: number; motivo: string; aoProximo: (() => void) | null } | null;
  aoFechar: () => void;
  /** Abre outro dia da mesma linha (as setas), sem fechar o modal. */
  aoTrocarDeDia: (data: string) => void;
  /** `null` enquanto nenhum dia foi aberto — o modal nao desenha nada. */
  dia: {
    linhaId: string;
    pessoaNome: string;
    data: string;
    /** O dia vizinho no periodo; `null` nas pontas. */
    diaAnterior: string | null;
    diaSeguinte: string | null;
    previsto: PrevistoDoDia | null;
    celula: CelulaDaGrade | null;
    /** O que o relogio de ponto registrou neste dia — so leitura, ao lado do realizado. */
    relogio: RelogioDoDia;
    /** Os outros dias da linha — de onde a TE escolhe o dia trabalhado. */
    outrosDias: readonly OutroDiaDaLinha[];
    /** A TE que aponta **este** dia como trabalhado, quando ha uma. */
    trocaQueTrabalhou: CelulaDaGrade | null;
    /** A marca do "!" deste dia; `null` sem marca. */
    sinalizacao: SinalizacaoDaGrade | null;
  } | null;
  eventos: readonly EventoDaGrade[];
  blocos: readonly BlocoDaGrade[];
  gravar: (formData: FormData) => void;
  apagar: (formData: FormData) => void;
  aplicar: (celula: CelulaDaGrade | null) => void;
  /** O "!": `true` sinaliza (ou reabre), `false` tira a marca pendente. */
  aoSinalizar: (sinalizado: boolean) => void;
  /** A observacao da marca: o que conferir. */
  aoAnotar: (observacao: string) => void;
}) {
  return (
    <Sheet
      open={dia !== null}
      modal={false}
      onOpenChange={(proximo) => (proximo ? null : aoFechar())}
    >
      <SheetContent
        className="w-[400px] gap-0 outline-none sm:max-w-[400px]"
        // Clicar na grade troca o dia; o painel so fecha pelo X e pelo Esc.
        onInteractOutside={(evento) => evento.preventDefault()}
        /*
          O foco abre no proprio painel, e nao no primeiro campo: as setas
          trocam de dia e as letras escolhem a sigla, e os dois atalhos so
          valem fora de um campo de digitacao. O Tab leva ao primeiro botao.
        */
        onOpenAutoFocus={(evento) => {
          evento.preventDefault();
          (evento.currentTarget as HTMLElement | null)?.focus();
        }}
      >
        {dia ? (
          /*
            `key` no proprio conteudo: os campos guardam estado local. Ela leva
            o dia **e o que a celula diz**, porque as duas mudancas pedem
            remontar: trocar de dia sem isso mostraria o anterior, e gravar sem
            isso deixaria os campos nao controlados voltarem ao valor antigo — o
            React reseta o formulario depois da action. Pelo mesmo caminho, a
            recusa do servidor (que devolve a celula ao que estava) devolve
            tambem os campos.
          */
          <Conteudo
            key={`${chaveDaCelula(dia.linhaId, dia.data)}:${JSON.stringify(dia.celula)}`}
            dia={dia}
            eventos={eventos}
            blocos={blocos}
            gravar={gravar}
            apagar={apagar}
            aplicar={aplicar}
            aoTrocarDeDia={aoTrocarDeDia}
            aoSinalizar={aoSinalizar}
            aoAnotar={aoAnotar}
            fila={fila}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function Conteudo({
  dia,
  eventos,
  blocos,
  gravar,
  apagar,
  aplicar,
  aoTrocarDeDia,
  aoSinalizar,
  aoAnotar,
  fila,
}: {
  fila: Parameters<typeof PainelDoDia>[0]["fila"];
  dia: NonNullable<Parameters<typeof PainelDoDia>[0]["dia"]>;
  eventos: readonly EventoDaGrade[];
  blocos: readonly BlocoDaGrade[];
  gravar: (formData: FormData) => void;
  apagar: (formData: FormData) => void;
  aplicar: (celula: CelulaDaGrade | null) => void;
  aoTrocarDeDia: (data: string) => void;
  aoSinalizar: (sinalizado: boolean) => void;
  aoAnotar: (observacao: string) => void;
}) {
  const { celula, previsto } = dia;

  /*
    Trocar de dia pelas setas remonta este conteudo (a `key` e o dia), e o que
    estava digitado e nao gravado iria junto. Por isso a troca compara o
    formulario com o retrato tirado ao abrir: diferente, a primeira seta so
    avisa, e a segunda troca sem gravar. O retrato e do `FormData`, e nao de
    cada estado, para alcancar tambem os campos nao controlados (destino e
    observacao) sem que cada um precise se lembrar de avisar.
  */
  const formulario = useRef<HTMLFormElement>(null);
  const retrato = useRef<string | null>(null);
  const [avisoDeTroca, setAvisoDeTroca] = useState(false);

  useEffect(() => {
    retrato.current = formulario.current ? retratoDoFormulario(formulario.current) : null;

    /*
      Gravar e trocar de dia remontam este conteudo, e o botao clicado sai do
      DOM levando o foco junto. Sem devolve-lo ao painel, o Tab recomecaria do
      topo da pagina, e os atalhos (setas e letras) parariam de valer.
    */
    const painel = formulario.current?.closest<HTMLElement>("[data-slot=sheet-content]");

    if (painel && !painel.contains(document.activeElement)) {
      painel.focus();
    }
  }, []);

  /** A seta e o botao do cabecalho passam pelo mesmo lugar. */
  function trocarPara(destino: string | null) {
    if (!destino) {
      return;
    }

    const alterado =
      formulario.current !== null &&
      retrato.current !== null &&
      retratoDoFormulario(formulario.current) !== retrato.current;

    if (alterado && !avisoDeTroca) {
      setAvisoDeTroca(true);
      return;
    }

    aoTrocarDeDia(destino);
  }

  /*
    Sigla e horario sao controlados; o resto e nao controlado.

    Nao e capricho: e a sigla que decide se o dia precisa dizer quem cobriu ou
    para onde a pessoa foi, e sao os dois horarios que se exigem um ao outro.
    Com o valor em estado, essas exigencias viram `required` do proprio
    navegador — o dia incompleto para de custar um roundtrip para ser recusado.
  */
  const [eventoId, setEventoId] = useState(celula?.eventoId ?? "");
  const [horaEntrada, setHoraEntrada] = useState(celula?.horaEntrada ?? "");
  const [horaSaida, setHoraSaida] = useState(celula?.horaSaida ?? "");
  const [erroDoHorario, setErroDoHorario] = useState<string | null>(null);

  /*
    Quem cobriu o dia guarda **o valor e o nome**, e nao so o id.

    O nome vem da celula ja gravada (ou da opcao escolhida na busca), porque a
    lista de pessoas nao existe mais aqui: o campo pergunta ao servidor conforme
    se digita, e nada disso vem com a grade. Sem guardar o nome, o campo
    fechado nao teria o que mostrar de um dia que ja nomeia alguem.
  */
  const [pessoa, setPessoa] = useState<{ valor: string; nome: string | null }>({
    valor: celula?.pessoa ?? "",
    nome: celula?.pessoaNome ?? null,
  });
  const [erroDaPessoa, setErroDaPessoa] = useState<string | null>(null);

  /*
    A cobertura que virou hora extra.

    Controlado como a sigla e o horario, e pela mesma razao: o que ele lanca sao
    os dois horarios do dia, entao a tela precisa saber se eles existem antes de
    mandar. O valor viaja num campo escondido porque a caixa do Radix e um
    `button` — o mesmo motivo pelo qual a tela de acessos posta os seus assim.
  */
  const [extra, setExtra] = useState(celula?.extra ?? false);
  const [erroDoExtra, setErroDoExtra] = useState<string | null>(null);

  /*
    O intervalo que nao houve.

    Controlada e postada num campo escondido como a do extra, e pelo mesmo
    motivo: a caixa do Radix e um `button`, e botao nao posta valor. O que ela
    nao tem e recusa nenhuma — ela nao depende de horario, porque nao diz quanto
    o intervalo teria durado, e sim que ele nao aconteceu.
  */
  const [intrajornada, setIntrajornada] = useState(celula?.intrajornada ?? false);

  /*
    A folga em que a pessoa trabalhou no lugar deste dia — so quando a sigla
    pede (a TE). Controlado porque e ele que decide de que dia o quadro abaixo
    mostra as marcacoes.
  */
  const [dataTrabalhada, setDataTrabalhada] = useState(celula?.dataTrabalhada ?? "");

  const evento = eventos.find((atual) => atual.id === eventoId) ?? null;

  /*
    As letras digitadas fora de um campo, juntas enquanto chegam em menos de
    0,8s: "T" escolhe o T, "TE" o TE. Vale a sigla exata; sem ela, a primeira
    que comeca com o que foi digitado.
  */
  const digitado = useRef({ texto: "", em: 0 });

  function escolherPelaLetra(letra: string) {
    const agora = Date.now();
    const texto =
      (agora - digitado.current.em < 800 ? digitado.current.texto : "") + letra.toUpperCase();
    digitado.current = { texto, em: agora };

    const escolhido =
      eventos.find((atual) => atual.codigo.toUpperCase() === texto) ??
      eventos.find((atual) => atual.codigo.toUpperCase().startsWith(texto));

    if (escolhido) {
      setEventoId(escolhido.id);
    }
  }

  // Sem lista de dependencias: o ouvinte e refeito a cada render e sempre ve o
  // `trocarPara` atual. Custa um add/remove por render do painel.
  useEffect(() => {
    function aoTeclar(tecla: KeyboardEvent) {
      const letra = /^[a-z0-9]$/i.test(tecla.key);

      if (tecla.key !== "ArrowLeft" && tecla.key !== "ArrowRight" && !letra) {
        return;
      }

      if (
        tecla.defaultPrevented ||
        tecla.altKey ||
        tecla.ctrlKey ||
        tecla.metaKey ||
        tecla.shiftKey
      ) {
        return;
      }

      // Dentro de um campo a seta e do campo: anda no texto, muda o horario,
      // troca a opcao do `<select>`.
      if (ehCampoDeDigitacao(tecla.target)) {
        return;
      }

      // So com o foco no painel: na grade ou num menu, a tecla e de quem tem o
      // foco.
      const painel = formulario.current?.closest("[data-slot=sheet-content]");

      if (!(tecla.target instanceof Node) || !painel?.contains(tecla.target)) {
        return;
      }

      tecla.preventDefault();

      if (letra) {
        if (!dia.trocaQueTrabalhou) {
          escolherPelaLetra(tecla.key);
        }
        return;
      }

      trocarPara(tecla.key === "ArrowLeft" ? dia.diaAnterior : dia.diaSeguinte);
    }

    window.addEventListener("keydown", aoTeclar);

    return () => window.removeEventListener("keydown", aoTeclar);
  });

  /**
   * Copia o previsto para os campos — o caso mais comum de todos, que e o dia
   * ter acontecido como estava previsto.
   *
   * Escreve nos campos em vez de gravar direto: quem clica ainda pode ajustar o
   * horario antes de salvar, e o dia so vira registro quando alguem confirma.
   */
  function copiarDoPrevisto() {
    if (!previsto) {
      return;
    }

    setEventoId(eventos.find((atual) => atual.codigo === previsto.eventoCodigo)?.id ?? "");
    setHoraEntrada(previsto.entrada ?? "");
    setHoraSaida(previsto.saida ?? "");
    setErroDoHorario(null);
    setErroDoExtra(null);
  }

  /**
   * Grava o dia: a celula muda **antes** do servidor responder e o modal fecha
   * no mesmo gesto.
   *
   * As duas coisas juntas sao o que faz preencher um mes inteiro nao custar um
   * roundtrip por dia. A action continua conferindo tudo do outro lado: o que
   * ela recusar volta como aviso, e a celula desfeita volta ao que estava.
   */
  /**
   * O que a tela consegue recusar sozinha, antes de qualquer ida ao servidor.
   *
   * Sao as tres exigencias que o `required` do navegador nao alcanca: o par de
   * horarios (que ele so sabe exigir um do outro), a sigla que pede pessoa (o
   * campo viaja num `input[type=hidden]`, fora da validacao nativa) e o extra
   * (que precisa dos dois horarios para virar lancamento). O destino continua
   * sendo um `<select>` de verdade, e esse o navegador barra sozinho.
   *
   * A action confere as tres de novo — ela e um POST publico.
   */
  function conferir() {
    if (horaEntrada && horaEntrada === horaSaida) {
      setErroDoHorario("Entrada e saída iguais: seriam 24h ou nenhuma");
      return false;
    }

    if (evento?.exigePessoa && !pessoa.valor) {
      setErroDaPessoa("Informe quem cobriu");
      return false;
    }

    /*
      O extra e um horario, e nao um aviso: e dele que sai a duracao que alguem
      vai conferir e pagar. Sem os dois campos nao ha lancamento a fazer — e
      quem quer o horario da funcao tem o "Igual ao previsto" a um clique.
    */
    if (extra && (!horaEntrada || !horaSaida)) {
      setErroDoExtra("Extra: informe a entrada e a saída do dia");
      return false;
    }

    return true;
  }

  // Nenhum dos dois fecha o modal: a celula nova muda a `key` do conteudo, e ele
  // remonta mostrando o dia como ficou.
  function enviar(formData: FormData) {
    aplicar(montarCelula(formData));
    gravar(formData);
  }

  function apagarEsteDia(formData: FormData) {
    aplicar(null);
    apagar(formData);
  }

  /**
   * A celula como ela vai ficar — desenhada na grade antes da resposta.
   *
   * O que o formulario manda ja e o dia inteiro, entao nada aqui e adivinhacao:
   * a sigla e a cor saem da lista de eventos, o bloco de destino da de blocos, e
   * o nome de quem cobriu do proprio campo — que o guardou junto do valor,
   * porque a lista de pessoas nao vive mais nesta tela. Tudo vazio significa dia
   * apagado — a mesma conta que a action faz para decidir entre gravar e apagar.
   */
  function montarCelula(formData: FormData): CelulaDaGrade | null {
    const texto = (campo: string) => String(formData.get(campo) ?? "").trim() || null;

    const escolhido = texto("eventoId");
    const entrada = texto("horaEntrada");
    const saida = texto("horaSaida");
    const destinoId = texto("destino");
    const observacao = texto("observacao");

    if (
      !escolhido &&
      !entrada &&
      !saida &&
      !pessoa.valor &&
      !destinoId &&
      !observacao &&
      // A intrajornada sozinha mantem o dia: "nao teve intervalo" e uma coisa a
      // dizer sobre ele. A action faz a mesma conta.
      !intrajornada
    ) {
      return null;
    }

    const sigla = eventos.find((atual) => atual.id === escolhido) ?? null;
    const bloco = blocos.find((atual) => atual.funcaoId === destinoId) ?? null;

    return {
      data: dia.data,
      eventoId: escolhido,
      eventoCodigo: sigla?.codigo ?? null,
      eventoCor: sigla?.cor ?? null,
      horaEntrada: entrada,
      horaSaida: saida,
      pessoa: pessoa.valor,
      pessoaNome: pessoa.nome,
      destinoId,
      destinoNome: bloco ? `${bloco.postoCodigo} · ${bloco.funcaoNome}` : null,
      observacao,
      extra,
      intrajornada,
      dataTrabalhada: sigla?.exigeDiaTrabalhado ? texto("dataTrabalhada") : null,
    };
  }

  const explicacaoDaSigla = dia.trocaQueTrabalhou
    ? `Trabalhado no lugar de ${formatarData(dia.trocaQueTrabalhou.data)} (${dia.trocaQueTrabalhou.eventoCodigo}): mude naquele dia.`
    : evento
      ? evento.rotulo
      : "Sem sigla.";

  // Os campos que so algumas siglas pedem: sempre desenhados, e desabilitados
  // quando nao valem. O que ja tem valor continua aberto (e postado), para dar
  // como apaga-lo depois de trocar a sigla.
  const pedePessoa = Boolean(evento?.exigePessoa || pessoa.valor);
  // A recusa fala da sigla que pedia alguem: trocada por outra, nao vale mais.
  const recusaDaPessoa = evento?.exigePessoa ? erroDaPessoa : null;
  const pedeDestino = Boolean(evento?.exigeDestino || celula?.destinoId);

  return (
    <>
      <SheetHeader className="gap-1 border-b">
        <SheetTitle className="truncate pr-8" title={nomeParaExibir(dia.pessoaNome)}>
          {nomeParaExibir(dia.pessoaNome)}
        </SheetTitle>
        <div className="-ml-1.5 flex h-6 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={!dia.diaAnterior}
            onClick={() => trocarPara(dia.diaAnterior)}
            title="Dia anterior (seta para a esquerda)"
          >
            <ChevronLeft aria-hidden />
            <span className="sr-only">Dia anterior</span>
          </Button>
          <span className="text-foreground w-28 text-center text-sm font-medium whitespace-nowrap tabular-nums">
            {diaDaSemana(dia.data)} {formatarData(dia.data)}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            disabled={!dia.diaSeguinte}
            onClick={() => trocarPara(dia.diaSeguinte)}
            title="Dia seguinte (seta para a direita)"
          >
            <ChevronRight aria-hidden />
            <span className="sr-only">Dia seguinte</span>
          </Button>
          {fila ? (
            <div className="text-primary ml-auto flex items-center gap-1 text-xs font-medium whitespace-nowrap">
              <span>
                A decidir · {fila.posicao} de {fila.total}
              </span>
              {fila.aoProximo ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="text-primary"
                  onClick={fila.aoProximo}
                >
                  Próximo
                  <ChevronRight aria-hidden />
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
        <SheetDescription className="h-5 truncate leading-5">
          {previsto ? (
            <>
              Previsto <span className="text-foreground font-medium">{previsto.eventoCodigo}</span>
              {previsto.entrada ? ` · ${previsto.entrada}–${previsto.saida}` : null}
            </>
          ) : (
            "Sem previsto: a função não tem vigência neste dia."
          )}
        </SheetDescription>
        {/* Uma linha so para os dois avisos, desenhada mesmo vazia. O da troca
            vence: e ele que explica por que a seta nao andou. */}
        <p
          role="status"
          className="text-aviso h-4 truncate text-xs leading-4"
          title={avisoDeTroca ? AVISO_DE_TROCA : fila?.motivo}
        >
          {avisoDeTroca ? AVISO_DE_TROCA : fila?.motivo}
        </p>
      </SheetHeader>

      {/*
        A recusa mora no `onSubmit`, e nao dentro da action.

        O React reseta o formulario depois de **toda** action — inclusive a que
        devolveu sem enviar nada. Recusar la dentro limparia justamente o que a
        pessoa acabou de digitar: os campos nao controlados voltariam ao valor
        inicial e a caixa do extra se desmarcaria sozinha (o Radix repassa o
        `reset` do formulario para o `onCheckedChange`), levando junto o aviso
        que explicava a recusa. Com `preventDefault`, a action nem comeca.
      */}
      <form
        ref={formulario}
        action={enviar}
        onSubmit={(envio) => {
          if (!conferir()) {
            envio.preventDefault();
          }
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <input type="hidden" name="linhaId" value={dia.linhaId} />
        <input type="hidden" name="data" value={dia.data} />

        {/*
          O rodape rola junto com os campos e gruda embaixo so quando eles nao
          cabem: num dia comum o "Gravar" fica logo depois da observacao, e nao
          no pe de um painel de 900px — eram meia tela de mouse a cada dia.
        */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className="space-y-4 p-4">
            <Relogio
              relogio={dia.relogio}
              previsto={previsto}
              sinalizacao={dia.sinalizacao}
              aoSinalizar={aoSinalizar}
              aoAnotar={aoAnotar}
            />

            <fieldset className="space-y-2" disabled={dia.trocaQueTrabalhou !== null}>
              {/* "Igual ao previsto" mora aqui, ao lado das siglas que ele escolhe,
                e nao no rodape: e o primeiro gesto do dia comum. O botao na
                legenda nao se desabilita com o fieldset (regra do HTML). */}
              <legend className="mb-2 flex w-full items-center justify-between gap-2 text-sm font-medium">
                O que aconteceu
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="-my-1 font-normal"
                  disabled={!previsto}
                  onClick={copiarDoPrevisto}
                >
                  <Wand2 aria-hidden />
                  Igual ao previsto
                </Button>
              </legend>
              <input type="hidden" name="eventoId" value={eventoId} />
              {/*
              Um botao por sigla, na cor do evento: um clique escolhe, e a letra
              no teclado tambem (fora de um campo). Clicar na escolhida a tira.
              O dia trabalhado de uma TE ja tem o que dizer: e trabalho, e quem
              o diz e a TE — outra sigla aqui contaria o mesmo dia duas vezes.
            */}
              <div
                role="radiogroup"
                aria-label="O que aconteceu"
                aria-describedby={dia.trocaQueTrabalhou ? "dia-eventoId-troca" : undefined}
                className="flex flex-wrap gap-1.5"
              >
                {eventos.map((atual) => {
                  const escolhido = atual.id === eventoId;

                  return (
                    <button
                      key={atual.id}
                      type="button"
                      role="radio"
                      aria-checked={escolhido}
                      title={atual.rotulo}
                      onClick={() => setEventoId(escolhido ? "" : atual.id)}
                      className={cn(
                        "focus-visible:ring-ring/50 inline-flex h-7 min-w-9 items-center justify-center rounded-md px-2 font-mono text-xs font-medium transition-shadow outline-none focus-visible:ring-3 disabled:opacity-50",
                        classesDaCor(atual.cor),
                        escolhido
                          ? "ring-primary ring-offset-background ring-2 ring-offset-1"
                          : "opacity-80 hover:opacity-100",
                      )}
                    >
                      {atual.codigo}
                    </button>
                  );
                })}
              </div>
              <p
                id="dia-eventoId-troca"
                className="text-muted-foreground h-4 truncate text-xs leading-4"
                title={explicacaoDaSigla}
              >
                {explicacaoDaSigla}
              </p>
            </fieldset>

            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="dia-horaEntrada">Entrada</Label>
                  <Input
                    id="dia-horaEntrada"
                    name="horaEntrada"
                    type="time"
                    value={horaEntrada}
                    onChange={(campo) => {
                      setHoraEntrada(campo.target.value);
                      setErroDoHorario(null);
                      // O aviso do extra fala justamente destes dois campos: deixa-lo
                      // na tela depois de preenchidos seria cobrar o que ja foi feito.
                      setErroDoExtra(null);
                    }}
                    // Um horario sem o outro nao mede jornada nenhuma — mesma regra do
                    // `check preenchimento_dias_horario_completo`. Aqui ela e so o
                    // atalho: a action confere de novo.
                    required={horaSaida !== ""}
                    aria-invalid={Boolean(erroDoHorario)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dia-horaSaida">Saída</Label>
                  <Input
                    id="dia-horaSaida"
                    name="horaSaida"
                    type="time"
                    value={horaSaida}
                    onChange={(campo) => {
                      setHoraSaida(campo.target.value);
                      setErroDoHorario(null);
                      setErroDoExtra(null);
                    }}
                    required={horaEntrada !== ""}
                    aria-invalid={Boolean(erroDoHorario)}
                    aria-describedby={erroDoHorario ? "dia-horario-erro" : "dia-horario-ajuda"}
                  />
                </div>
              </div>
              <p
                id={erroDoHorario ? "dia-horario-erro" : "dia-horario-ajuda"}
                className={cn(
                  "h-4 truncate text-xs leading-4",
                  erroDoHorario ? "text-destructive" : "text-muted-foreground",
                )}
              >
                {erroDoHorario ?? "Só quando difere do previsto."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0 space-y-1.5">
                <RotuloDoDetalhe
                  htmlFor="dia-pessoa"
                  ativo={pedePessoa}
                  obrigatorio={evento?.exigePessoa}
                  erro={recusaDaPessoa}
                >
                  Quem cobriu / trocou
                </RotuloDoDetalhe>
                {/* Desabilitado, o campo escondido continua postando o vazio. */}
                <CampoPessoa
                  id="dia-pessoa"
                  name="pessoa"
                  valor={pessoa.valor}
                  nome={pessoa.nome}
                  textoVazio="Ninguém"
                  aoEscolher={(escolha) => {
                    setPessoa(escolha);
                    setErroDaPessoa(null);
                  }}
                  invalido={recusaDaPessoa !== null}
                  desabilitado={!pedePessoa}
                />
              </div>

              {/* O destino nao e controlado: o que o dia ja tem fica no
                  `defaultValue`. `<select>` desabilitado nao posta, e o campo
                  escondido manda o vazio no lugar dele. */}
              <div className="min-w-0 space-y-1.5">
                <RotuloDoDetalhe
                  htmlFor="dia-destino"
                  ativo={pedeDestino}
                  obrigatorio={evento?.exigeDestino}
                >
                  Para onde
                </RotuloDoDetalhe>
                {pedeDestino ? null : <input type="hidden" name="destino" value="" />}
                <NativeSelect
                  id="dia-destino"
                  name="destino"
                  className="h-8"
                  defaultValue={celula?.destinoId ?? ""}
                  disabled={!pedeDestino}
                  required={evento?.exigeDestino}
                >
                  <option value="">Nenhum</option>
                  {blocos.map((bloco) => (
                    <option key={bloco.funcaoId} value={bloco.funcaoId}>
                      {bloco.postoCodigo} · {bloco.funcaoNome}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>

            <CampoDiaTrabalhado
              ativo={Boolean(evento?.exigeDiaTrabalhado)}
              valor={dataTrabalhada}
              aoEscolher={setDataTrabalhada}
              outrosDias={dia.outrosDias}
              eventos={eventos}
              aoUsarMarcacoes={(entrada, saida) => {
                setHoraEntrada(entrada);
                setHoraSaida(saida);
                setErroDoHorario(null);
                setErroDoExtra(null);
              }}
            />

            {/* Os valores em campos escondidos: a caixa do Radix e um `button`, e
              botao nao posta valor nenhum. */}
            <input type="hidden" name="extra" value={extra ? "on" : ""} />
            <input type="hidden" name="intrajornada" value={intrajornada ? "on" : ""} />

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="dia-extra"
                  checked={extra}
                  onCheckedChange={(marcado) => {
                    setExtra(marcado === true);
                    setErroDoExtra(null);
                  }}
                  aria-invalid={Boolean(erroDoExtra)}
                />
                {/* A recusa troca o rotulo, em vez de abrir uma linha embaixo. */}
                <Label
                  htmlFor="dia-extra"
                  className={cn(
                    "truncate leading-4 font-normal",
                    erroDoExtra && "text-destructive",
                  )}
                >
                  {erroDoExtra ?? "Extra — lança as horas em Horas extras"}
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="dia-intrajornada"
                  checked={intrajornada}
                  onCheckedChange={(marcado) => setIntrajornada(marcado === true)}
                />
                <Label htmlFor="dia-intrajornada" className="font-normal">
                  Intrajornada não usufruída
                </Label>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="dia-observacao">Observação</Label>
              <Textarea
                id="dia-observacao"
                name="observacao"
                rows={2}
                className="field-sizing-fixed h-16 resize-none"
                maxLength={200}
                defaultValue={celula?.observacao ?? ""}
                placeholder="Cobriu em TI, atestado entregue..."
              />
            </div>
          </div>

          <SheetFooter className="bg-background sticky bottom-0 mt-0 flex-row items-center border-t">
            {/* Sempre desenhado, para o rodape nao mudar de forma no primeiro
              "Gravar"; sem registro, desabilitado. Pertence ao formulario de
              baixo pelo atributo `form`: `<form>` dentro de `<form>` nao existe
              em HTML. */}
            <Button type="submit" form="dia-apagar" variant="ghost" size="sm" disabled={!celula}>
              <Trash2 aria-hidden />
              Apagar dia
            </Button>

            {/* Sem estado de "gravando": o dia ja esta desenhado na grade e no
              painel. O aviso so aparece se o servidor recusar. */}
            <Button type="submit" className="ml-auto">
              <Save aria-hidden />
              Gravar
            </Button>
          </SheetFooter>
        </div>
      </form>

      {/* Formulario proprio, vazio de campos visiveis: apagar o dia e outro
          gesto, e nao salvar cinco campos vazios. */}
      <form id="dia-apagar" action={apagarEsteDia} hidden>
        <input type="hidden" name="linhaId" value={dia.linhaId} />
        <input type="hidden" name="data" value={dia.data} />
      </form>
    </>
  );
}

/** A primeira seta com alteracao pendente so avisa; a segunda troca sem gravar. */
const AVISO_DE_TROCA = "Alterações não gravadas: grave, ou use a seta de novo.";

/** O formulario inteiro numa string — o que se compara para saber se algo mudou. */
function retratoDoFormulario(formulario: HTMLFormElement) {
  return JSON.stringify(
    [...new FormData(formulario).entries()].map(([nome, valor]) => [nome, String(valor)]),
  );
}

/** Campo em que as setas ja querem dizer alguma coisa. */
function ehCampoDeDigitacao(alvo: EventTarget | null) {
  if (!(alvo instanceof HTMLElement)) {
    return false;
  }

  if (
    alvo.isContentEditable ||
    alvo instanceof HTMLTextAreaElement ||
    alvo instanceof HTMLSelectElement
  ) {
    return true;
  }

  if (alvo instanceof HTMLInputElement) {
    return !["button", "checkbox", "radio", "submit", "reset", "hidden"].includes(alvo.type);
  }

  // A lista de quem cobriu e outros comboboxes andam pelas setas.
  return alvo.closest("[role=listbox], [role=combobox], [role=menu]") !== null;
}

/**
 * O que o relogio de ponto registrou neste dia, ao lado do que a grade diz.
 *
 * So leitura: nada aqui preenche o dia. Serve para quem esta preenchendo ver na
 * hora se a pessoa bateu ponto, se o horario fugiu do previsto e se vale marcar
 * Extra.
 */
function Relogio({
  relogio,
  previsto,
  sinalizacao,
  aoSinalizar,
  aoAnotar,
}: {
  relogio: RelogioDoDia;
  previsto: PrevistoDoDia | null;
  sinalizacao: SinalizacaoDaGrade | null;
  aoSinalizar: (sinalizado: boolean) => void;
  aoAnotar: (observacao: string) => void;
}) {
  const tom = tomDoRelogio(relogio, previsto);

  const { notas, linha, detalhe, tomDoDetalhe } = lerRelogio(relogio, previsto);

  // Quatro linhas de altura fixa, qualquer que seja o dia: o titulo, as
  // batidas, a conta e a marca do "!". O que nao cabe e cortado e fica no
  // `title`.
  return (
    <section
      aria-labelledby="dia-relogio"
      className={cn("space-y-1 rounded-md px-3 py-2", CLASSE_DO_TOM[tom])}
    >
      <div className="text-muted-foreground flex h-4 items-center justify-between gap-2 text-xs">
        <h3 id="dia-relogio" className="font-medium whitespace-nowrap">
          Relógio de ponto
        </h3>
        <span className="truncate text-[11px]">{notas}</span>
      </div>
      {linha}
      <p
        className={cn(
          "h-4 truncate text-xs leading-4",
          tomDoDetalhe === "aviso" ? "text-aviso font-medium" : "text-muted-foreground",
        )}
        title={detalhe}
      >
        {detalhe}
      </p>
      <div className="flex h-7 items-center gap-2">
        <ObservacaoDaMarca
          // A observacao gravada e o valor inicial: mudou por fora (resposta da
          // action, recusa desfeita), o campo remonta com ela.
          key={`${sinalizacao?.estado}:${sinalizacao?.observacao ?? ""}`}
          sinalizacao={sinalizacao}
          aoAnotar={aoAnotar}
        />
        <BotaoDeSinalizar estado={sinalizacao?.estado ?? null} aoSinalizar={aoSinalizar} />
      </div>
    </section>
  );
}

/**
 * Como as marcacoes do dia se comparam com as que o previsto espera:
 *
 * - `ok`: tantas batidas quantas a escala pede (4 com intervalo, 2 sem);
 * - `ausente`: dia de trabalho e nenhuma batida;
 * - `inconsistente`: batidas, mas em numero diferente do esperado (2 de 4) —
 *   ou batidas num dia de folga;
 * - `neutro`: nada a comparar (sem carga, fora da janela, freelancer, dia sem
 *   previsto, folga sem batida).
 *
 * Conta so a quantidade, como a apuracao do ponto faz antes de somar horas: e o
 * numero de marcacoes que denuncia a batida faltando.
 */
type TomDoRelogio = "ok" | "ausente" | "inconsistente" | "neutro";

function tomDoRelogio(relogio: RelogioDoDia, previsto: PrevistoDoDia | null): TomDoRelogio {
  if (relogio.situacao !== "apurado" || !previsto) {
    return "neutro";
  }

  const batidas = relogio.batidas.length;
  const esperadas = previsto.natureza === "trabalho" ? previsto.marcacoes : 0;

  if (esperadas === 0) {
    return batidas === 0 ? "neutro" : "inconsistente";
  }

  if (batidas === 0) {
    return "ausente";
  }

  return batidas === esperadas ? "ok" : "inconsistente";
}

/** O fundo de cada tom: os tokens de situacao, bem claros, com o texto ao lado. */
const CLASSE_DO_TOM: Record<TomDoRelogio, string> = {
  ok: "bg-ok/10",
  ausente: "bg-destructive/10",
  inconsistente: "bg-aviso/15",
  neutro: "bg-muted/40",
};

/**
 * O "!" do dia: sinaliza para a tela "Dias sinalizados", ao lado das
 * marcacoes — que e o que costuma motivar a marca.
 *
 * Fora do formulario do dia, e `type="button"`: sinalizar nao grava nem exige o
 * que estiver digitado nos campos. Pendente, o clique tira a marca; resolvida,
 * o clique a devolve aos pendentes (tirar uma resolvida apagaria o registro de
 * que o dia foi conferido).
 */
function BotaoDeSinalizar({
  estado,
  aoSinalizar,
}: {
  estado: SinalizacaoDaGrade["estado"] | null;
  aoSinalizar: (sinalizado: boolean) => void;
}) {
  const pendente = estado === "pendente";

  return (
    <Button
      type="button"
      variant={pendente ? "destructive" : "ghost"}
      size="xs"
      className="ml-auto shrink-0"
      onClick={() => aoSinalizar(!pendente)}
      aria-pressed={pendente}
      title={
        pendente
          ? "Dia sinalizado — clique para tirar a marca"
          : estado === "resolvida"
            ? "Sinalização resolvida — clique para sinalizar de novo"
            : "Sinalizar este dia para conferir em Dias sinalizados"
      }
    >
      <CircleAlert aria-hidden />
      {pendente ? "Sinalizado" : estado === "resolvida" ? "Resolvido" : "Sinalizar"}
    </Button>
  );
}

/**
 * O que conferir no dia sinalizado, em uma frase: vai na tela "Dias
 * sinalizados" e na mensagem ao responsavel do posto.
 *
 * Fora do formulario do dia, como o "!": grava sozinha ao sair do campo (ou no
 * Enter), e nao no "Gravar dia" — senao anotar exigiria gravar o dia junto. Sair
 * do campo e o que acontece antes de trocar de dia pelas setas ou pelos botoes,
 * entao o que se escreveu nao fica para tras. Na marca resolvida e so leitura:
 * reabrir pelo "!" volta a deixar editar.
 */
function ObservacaoDaMarca({
  sinalizacao,
  aoAnotar,
}: {
  sinalizacao: SinalizacaoDaGrade | null;
  aoAnotar: (observacao: string) => void;
}) {
  const observacao = sinalizacao?.observacao ?? null;
  const [texto, setTexto] = useState(observacao ?? "");

  if (sinalizacao?.estado !== "pendente") {
    return observacao ? (
      <p className="text-muted-foreground truncate text-xs" title={observacao}>
        Conferir: {observacao}
      </p>
    ) : null;
  }

  function gravarSeMudou() {
    if (texto.trim() !== (observacao ?? "")) {
      aoAnotar(texto);
    }
  }

  return (
    <Input
      aria-label="O que conferir (opcional)"
      className="h-6 md:text-xs"
      value={texto}
      title={texto || undefined}
      maxLength={OBSERVACAO_DA_SINALIZACAO_MAX}
      onChange={(evento) => setTexto(evento.target.value)}
      onBlur={gravarSeMudou}
      onKeyDown={(evento) => {
        if (evento.key === "Enter") {
          evento.preventDefault();
          gravarSeMudou();
        }
      }}
      placeholder="O que conferir (opcional)"
    />
  );
}

/** O que cada linha do quadro do relogio diz, em um texto curto por linha. */
type LeituraDoRelogio = {
  /** As explicacoes das marcas usadas nas batidas, ao lado do titulo. */
  notas: string | null;
  linha: React.ReactNode;
  detalhe: string;
  tomDoDetalhe: "aviso" | "neutro";
};

/** Uma frase no lugar das batidas, com a altura delas. */
function fraseDoRelogio(texto: string, classe?: string) {
  return (
    <p className={cn("h-5 truncate text-sm leading-5", classe)} title={texto}>
      {texto}
    </p>
  );
}

function lerRelogio(relogio: RelogioDoDia, previsto: PrevistoDoDia | null): LeituraDoRelogio {
  const semBatidas = { notas: null, tomDoDetalhe: "neutro" as const };

  switch (relogio.situacao) {
    case "freelancer":
      return {
        ...semBatidas,
        linha: fraseDoRelogio("Freelancer não bate ponto.", "text-muted-foreground"),
        detalhe: "",
      };

    case "sem_carga":
      return {
        ...semBatidas,
        linha: fraseDoRelogio("Sem arquivo de ponto.", "text-muted-foreground"),
        detalhe: "Nenhum arquivo importado nesta competência.",
      };

    case "fora_da_janela":
      return {
        ...semBatidas,
        linha: fraseDoRelogio("Dia ainda sem arquivo de ponto.", "text-muted-foreground"),
        detalhe: `Importado de ${formatarData(relogio.janela.inicio)} a ${formatarData(relogio.janela.fim)}.`,
      };

    case "apurado": {
      const { batidas } = relogio;
      const esperadas = previsto?.natureza === "trabalho" ? previsto.marcacoes : 0;

      if (batidas.length === 0) {
        return {
          ...semBatidas,
          linha: fraseDoRelogio(
            "Nenhuma batida neste dia.",
            esperadas > 0 ? "text-destructive" : undefined,
          ),
          detalhe: esperadas > 0 ? `Eram esperadas ${esperadas} marcações.` : "",
        };
      }

      const trabalhado = minutosTrabalhados(batidas);
      // A jornada liquida da escala (o intervalo ja descontado, a sexta de 8h
      // como 8h), e nao a distancia entre entrada e saida.
      const previstoMinutos = previsto?.minutos ?? null;
      const foraDoEsperado =
        previsto !== null && batidas.length !== esperadas
          ? esperadas > 0
            ? `${batidas.length} de ${esperadas} marcações`
            : "Batidas em dia de folga"
          : null;
      const conta =
        trabalhado === null
          ? "ímpar: as horas não se somam"
          : `${formatarMinutos(trabalhado)} trabalhadas${
              previstoMinutos !== null ? ` de ${formatarMinutos(previstoMinutos)} previstas` : ""
            }`;

      return {
        notas:
          [
            batidas.some((batida) => batida.incluida) ? "* incluída à mão" : null,
            batidas.some((batida) => batida.diaSeguinte) ? "+1 dia seguinte" : null,
          ]
            .filter(Boolean)
            .join(" · ") || null,
        linha: (
          // Ate oito marcacoes numa linha so: acima de quatro, a letra diminui.
          <p
            className={cn(
              "h-5 truncate font-mono leading-5",
              batidas.length > 4 ? "text-[11px] tracking-tight" : "text-sm",
            )}
          >
            {batidas.map((batida, indice) => (
              <Fragment key={indice}>
                {indice > 0 ? (batidas.length > 4 ? " " : " · ") : null}
                {batida.hora}
                {batida.incluida ? "*" : null}
                {batida.diaSeguinte ? (
                  <span className="text-muted-foreground text-[10px]" title="Dia seguinte">
                    +1
                  </span>
                ) : null}
              </Fragment>
            ))}
          </p>
        ),
        detalhe: [foraDoEsperado, conta].filter(Boolean).join(" · "),
        tomDoDetalhe: foraDoEsperado ? "aviso" : "neutro",
      };
    }
  }
}

/**
 * O rotulo de um campo que so algumas siglas pedem. Apagado quando o campo nao
 * vale; a recusa troca o texto dele, em vez de abrir uma linha embaixo.
 */
function RotuloDoDetalhe({
  htmlFor,
  ativo,
  obrigatorio,
  erro,
  children,
}: {
  htmlFor: string;
  ativo: boolean;
  obrigatorio?: boolean;
  erro?: string | null;
  children: React.ReactNode;
}) {
  return (
    <Label
      htmlFor={htmlFor}
      className={cn(
        "block h-3.5 truncate leading-3.5",
        !ativo && "text-muted-foreground",
        erro && "text-destructive",
      )}
    >
      {erro ?? children}
      {obrigatorio ? <span className="text-destructive"> *</span> : null}
    </Label>
  );
}

/** Um dia da mesma linha, como o campo do dia trabalhado precisa le-lo. */
export type OutroDiaDaLinha = {
  data: string;
  previsto: PrevistoDoDia | null;
  celula: CelulaDaGrade | null;
  relogio: RelogioDoDia;
};

/**
 * O dia trabalhado da TE e as marcacoes dele.
 *
 * So entram dias que a TE pode apontar: em branco ou com uma sigla de folga (o F
 * do "Preencher varios dias", que a gravacao substitui), e que nenhuma outra TE
 * ja apontou. Um dia com outra sigla ja diz o que aconteceu, e conta-lo de novo
 * como trabalho seria contar o mesmo dia duas vezes.
 *
 * As marcacoes sao do relogio, e nao viram nada sozinhas: "Usar as marcacoes"
 * escreve a primeira e a ultima nos campos de horario, e o dia so e gravado ao
 * confirmar — o mesmo gesto do "Igual ao previsto".
 */
function CampoDiaTrabalhado({
  ativo,
  valor,
  aoEscolher,
  outrosDias,
  eventos,
  aoUsarMarcacoes,
}: {
  /** A sigla escolhida pede o dia? Sem isso o campo fica no lugar, desabilitado. */
  ativo: boolean;
  valor: string;
  aoEscolher: (data: string) => void;
  outrosDias: readonly OutroDiaDaLinha[];
  eventos: readonly EventoDaGrade[];
  aoUsarMarcacoes: (entrada: string, saida: string) => void;
}) {
  const apontados = new Set(outrosDias.flatMap((outro) => outro.celula?.dataTrabalhada ?? []));
  const disponiveis = outrosDias.filter((outro) => {
    const natureza = eventos.find((atual) => atual.id === outro.celula?.eventoId)?.natureza;
    const livre = !outro.celula?.eventoId || natureza === "folga";

    return livre && !outro.celula?.dataTrabalhada && !apontados.has(outro.data);
  });
  const escolhido = ativo ? (outrosDias.find((outro) => outro.data === valor) ?? null) : null;
  const relogio = escolhido?.relogio ?? null;
  const batidas = relogio?.situacao === "apurado" ? relogio.batidas : [];
  const semMarcacoes =
    relogio === null
      ? "Marcações do dia"
      : relogio.situacao === "apurado"
        ? "Nenhuma marcação"
        : relogio.situacao === "freelancer"
          ? "Não bate ponto"
          : "Sem arquivo de ponto";

  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="min-w-0 space-y-1.5">
        <RotuloDoDetalhe htmlFor="dia-dataTrabalhada" ativo={ativo} obrigatorio={ativo}>
          Dia trabalhado
        </RotuloDoDetalhe>
        <NativeSelect
          id="dia-dataTrabalhada"
          name="dataTrabalhada"
          value={ativo ? valor : ""}
          onChange={(campo) => aoEscolher(campo.target.value)}
          title="A folga em que a pessoa trabalhou no lugar deste dia"
          disabled={!ativo}
          required
        >
          <option value="">{ativo ? "Escolha a folga" : "Nenhum"}</option>
          {ativo
            ? disponiveis.map((outro) => (
                <option key={outro.data} value={outro.data}>
                  {formatarData(outro.data)} — previsto{" "}
                  {outro.previsto?.eventoCodigo ?? "em branco"}
                  {outro.celula?.eventoCodigo ? ` · lançado ${outro.celula.eventoCodigo}` : ""}
                </option>
              ))
            : null}
        </NativeSelect>
      </div>

      <div className="min-w-0 space-y-1.5">
        <span
          className={cn(
            "block h-3.5 truncate font-mono text-xs leading-3.5",
            // Sem marcacoes o texto e o do botao apagado embaixo: nada a dizer aqui.
            batidas.length === 0 && "invisible",
          )}
          title={batidas.map((batida) => batida.hora).join(" · ")}
        >
          {batidas.map((batida) => batida.hora).join(" ") || "—"}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 w-full overflow-hidden"
          disabled={batidas.length < 2}
          onClick={() => aoUsarMarcacoes(batidas[0].hora, batidas[batidas.length - 1].hora)}
        >
          {batidas.length >= 2 ? "Usar as marcações" : semMarcacoes}
        </Button>
      </div>
    </div>
  );
}
