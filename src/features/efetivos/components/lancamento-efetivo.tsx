"use client";

import { LoaderCircle, X } from "lucide-react";
import {
  useActionState,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";

import { Tecla } from "@/components/tecla";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { salvarLancamento } from "@/features/efetivos/actions";
import { AvisoDeConflito } from "@/features/efetivos/components/aviso-de-conflito";
import {
  CaixaDeBusca,
  normalizarBusca as normalizar,
  type OpcaoDaBusca,
} from "@/features/efetivos/components/caixa-de-busca";
import {
  CampoPessoaDoEfetivo,
  type PessoaEscolhida,
} from "@/features/efetivos/components/campo-pessoa-do-efetivo";
import { interpretarHora } from "@/features/efetivos/horario";
import {
  estadoInicialLancamento,
  type CamposDoLancamento,
  type LancamentoDoDia,
  type LancamentoState,
  type LocalDoPosto,
  type PostoDoLancamento,
  type TipoDoLancamento,
} from "@/features/efetivos/types";
import { duracaoEmMinutos, formatarDuracao } from "@/features/escalas/jornada";
import { nomeParaExibir } from "@/lib/nome";
import { cn } from "@/lib/utils";

type Erros = Partial<Record<CamposDoLancamento, string>>;

/** A ordem dos campos na tela: o primeiro com erro recebe o foco. */
const ORDEM_DOS_CAMPOS = [
  "pessoa",
  "localId",
  "entrada",
  "saida",
  "tipoId",
  "contraparte",
  "postoOrigemId",
  "observacao",
] as const;

function rotuloDoPosto(posto: PostoDoLancamento) {
  return `${posto.codigo} · ${nomeParaExibir(posto.nome)}`;
}

/**
 * Uma pessoa lancada a mao no posto e no dia da tela: a linha que "+ Lancar
 * pessoa" abre no pe da tabela, e a mesma linha no lugar de um lancamento
 * quando ele e corrigido (`inicial`).
 *
 * O fluxo e de teclado: pessoa, local, entrada, saida, Enter — e, quando o dia
 * teve algo fora do normal, a caixa Excecao (Espaco) antes do Enter, com o
 * tipo e o que ele pede. Cada escolha leva o foco ao campo seguinte; depois de
 * adicionar, a linha fica aberta e o foco volta para a pessoa. Esc fecha.
 *
 * Data e posto nao sao campos: vem da barra e da lista de postos.
 */
export function LancamentoEfetivo({
  data,
  postoId,
  postos,
  locais,
  tipos,
  inicial,
  aoFechar,
}: {
  data: string;
  postoId: string;
  postos: PostoDoLancamento[];
  locais: LocalDoPosto[];
  tipos: TipoDoLancamento[];
  /** O lancamento sendo corrigido; sem ele, e uma pessoa nova. */
  inicial: LancamentoDoDia | null;
  aoFechar: () => void;
}) {
  const [, iniciarEnvio] = useTransition();
  const editandoId = inicial?.id ?? null;
  const doDia = inicial?.excecao ?? null;

  const [pessoaTexto, setPessoaTexto] = useState(inicial ? nomeParaExibir(inicial.nome) : "");
  const [pessoa, setPessoa] = useState<PessoaEscolhida | null>(
    inicial ? { valor: inicial.pessoa, nome: inicial.nome } : null,
  );
  const [localTexto, setLocalTexto] = useState(inicial?.local ?? "");
  const [localId, setLocalId] = useState<string | null>(inicial?.localId ?? null);
  const [entrada, setEntrada] = useState(inicial?.entrada ?? "");
  const [saida, setSaida] = useState(inicial?.saida ?? "");
  const [erros, setErros] = useState<Erros>({});

  // A excecao do dia. Desmarcada a caixa, nada daqui vai para o servidor.
  const [excecao, setExcecao] = useState(Boolean(doDia));
  const [tipoId, setTipoId] = useState(doDia?.tipoId ?? "");
  const [contraparteTexto, setContraparteTexto] = useState(
    doDia?.contraparte ? nomeParaExibir(doDia.contraparte.nome) : "",
  );
  const [contraparte, setContraparte] = useState<PessoaEscolhida | null>(
    doDia?.contraparte ?? null,
  );
  const [origemId, setOrigemId] = useState<string | null>(doDia?.postoOrigem?.id ?? null);
  const [origemTexto, setOrigemTexto] = useState(() => {
    const origem = doDia?.postoOrigem;

    if (!origem) {
      return "";
    }

    const posto = postos.find((item) => item.id === origem.id);
    return posto ? rotuloDoPosto(posto) : origem.codigo;
  });
  const [observacao, setObservacao] = useState(doDia?.observacao ?? "");

  /** Conflito de horario devolvido pela action, esperando a decisao. */
  const [conflitos, setConflitos] = useState<string[] | null>(null);
  /** O ultimo envio, para "Lancar mesmo assim" reenviar exatamente o mesmo. */
  const ultimoEnvio = useRef<FormData | null>(null);

  const campoPessoa = useRef<HTMLInputElement>(null);
  const campoLocal = useRef<HTMLInputElement>(null);
  const campoEntrada = useRef<HTMLInputElement>(null);
  const campoSaida = useRef<HTMLInputElement>(null);
  const campoTipo = useRef<HTMLSelectElement>(null);
  const campoContraparte = useRef<HTMLInputElement>(null);
  const campoOrigem = useRef<HTMLInputElement>(null);
  const campoObservacao = useRef<HTMLInputElement>(null);

  const alvos: Record<(typeof ORDEM_DOS_CAMPOS)[number], RefObject<HTMLElement | null>> = {
    pessoa: campoPessoa,
    localId: campoLocal,
    entrada: campoEntrada,
    saida: campoSaida,
    tipoId: campoTipo,
    contraparte: campoContraparte,
    postoOrigemId: campoOrigem,
    observacao: campoObservacao,
  };

  /**
   * Leva o foco ao campo seguinte **na hora**, e nao no proximo quadro: quem
   * digita rapido ja esta na tecla seguinte, e o "07" da entrada cairia no campo
   * do local.
   */
  function focar(campo: RefObject<HTMLElement | null>) {
    campo.current?.focus();
  }

  function limparCampos() {
    setPessoaTexto("");
    setPessoa(null);
    setLocalTexto("");
    setLocalId(null);
    setEntrada("");
    setSaida("");
    setTocados({ entrada: false, saida: false });
    limparExcecao();
    setExcecao(false);
    setErros({});
  }

  /** Os campos que dependem do tipo: trocar de tipo comeca do zero. */
  function limparExcecao() {
    setTipoId("");
    setContraparteTexto("");
    setContraparte(null);
    setOrigemTexto("");
    setOrigemId(null);
    setObservacao("");
  }

  function escolherPessoa(escolhida: PessoaEscolhida) {
    setPessoa(escolhida);
    setPessoaTexto(nomeParaExibir(escolhida.nome));
    setErros((atuais) => ({ ...atuais, pessoa: undefined }));
    focar(campoLocal);
  }

  // --- local (lista que ja veio com a pagina) ------------------------------
  const localSelecionado = locais.find((item) => item.id === localId) ?? null;
  const filtroLocal =
    localSelecionado && localTexto === localSelecionado.nome ? "" : normalizar(localTexto);
  const opcoesDeLocal: OpcaoDaBusca[] = locais
    .filter((item) => !filtroLocal || normalizar(item.nome).includes(filtroLocal))
    .map((item) => ({
      valor: item.id,
      rotulo: item.nome,
      detalhe: item.usos > 0 ? `${item.usos}x neste posto` : null,
    }));

  function escolherLocal(opcao: OpcaoDaBusca) {
    setLocalId(opcao.valor);
    setLocalTexto(opcao.rotulo);
    setErros((atuais) => ({ ...atuais, localId: undefined }));
    focar(campoEntrada);
  }

  // --- horario ------------------------------------------------------------
  /** Campos de horario que ja perderam o foco: so eles mostram "Horario invalido". */
  const [tocados, setTocados] = useState({ entrada: false, saida: false });

  /**
   * Ao sair do campo, "0730" vira "07:30"; o que nao e hora fica como esta.
   *
   * Le o estado, e nao o DOM (`evento.target.value`): depois de adicionar, o foco
   * salta para a pessoa **antes** de o React redesenhar os campos limpos, e o
   * `blur` da saida ainda veria o "19" no DOM — e o escreveria de volta.
   */
  function normalizarHora(campo: "entrada" | "saida") {
    (campo === "entrada" ? setEntrada : setSaida)((atual) => interpretarHora(atual) ?? atual);
    setTocados((atuais) => ({ ...atuais, [campo]: true }));
  }

  const entradaLida = interpretarHora(entrada);
  const saidaLida = interpretarHora(saida);
  const duracao =
    entradaLida && saidaLida && entradaLida !== saidaLida
      ? formatarDuracao(duracaoEmMinutos(entradaLida, saidaLida))
      : null;
  const erroEntrada =
    erros.entrada ??
    (tocados.entrada && entrada.trim() && !entradaLida ? "Horário inválido" : undefined);
  const erroSaida =
    erros.saida ?? (tocados.saida && saida.trim() && !saidaLida ? "Horário inválido" : undefined);

  // --- excecao ------------------------------------------------------------
  const tipo = tipos.find((item) => item.id === tipoId) ?? null;
  const comportamento = excecao ? (tipo?.comportamento ?? null) : null;
  const pedeContraparte = comportamento === "cobertura" || comportamento === "troca";
  const pedeOrigem = comportamento === "troca";

  const origemSelecionada = postos.find((item) => item.id === origemId) ?? null;
  const filtroOrigem =
    origemSelecionada && origemTexto === rotuloDoPosto(origemSelecionada)
      ? ""
      : normalizar(origemTexto);
  const opcoesDeOrigem: OpcaoDaBusca[] = postos
    .filter((item) => item.id !== postoId)
    .filter(
      (item) =>
        !filtroOrigem ||
        normalizar(item.codigo).includes(filtroOrigem) ||
        normalizar(item.nome).includes(filtroOrigem),
    )
    .map((item) => ({ valor: item.id, rotulo: item.codigo, detalhe: nomeParaExibir(item.nome) }));

  /**
   * Marcar a caixa leva o foco ao tipo. `flushSync` porque o `<select>` so
   * existe depois do render: sem ele o foco iria para um campo que ainda nao
   * esta na tela.
   */
  function alternarExcecao(marcada: boolean) {
    flushSync(() => {
      setExcecao(marcada);
      setErros((atuais) => ({
        ...atuais,
        tipoId: undefined,
        contraparte: undefined,
        postoOrigemId: undefined,
        observacao: undefined,
      }));

      if (!marcada) {
        limparExcecao();
      }
    });

    if (marcada) {
      focar(campoTipo);
    }
  }

  /**
   * Enter na caixa ou no select adiciona, como nos campos de texto. Nenhum dos
   * dois envia o formulario sozinho: o checkbox do Radix engole o Enter, e o
   * `<select>` nao tem envio implicito.
   */
  function enviarComEnter(evento: KeyboardEvent<HTMLElement>) {
    if (evento.key === "Enter") {
      evento.preventDefault();
      evento.currentTarget.closest("form")?.requestSubmit();
    }
  }

  // --- envio --------------------------------------------------------------
  const [, enviar, enviando] = useActionState(
    async (anterior: LancamentoState, formData: FormData) => {
      const resultado = await salvarLancamento(anterior, formData);

      if (resultado.status === "success") {
        toast.success(resultado.mensagem);
        setConflitos(null);

        if (editandoId) {
          aoFechar();
        } else {
          limparCampos();
          focar(campoPessoa);
        }
      } else if (resultado.conflitos) {
        setConflitos(resultado.conflitos);
      } else if (resultado.erros) {
        const recebidos = Object.fromEntries(
          Object.entries(resultado.erros).map(([campo, mensagens]) => [campo, mensagens?.[0]]),
        ) as Erros;
        setErros(recebidos);

        const primeiro = ORDEM_DOS_CAMPOS.find((campo) => recebidos[campo]);

        if (primeiro) {
          focar(alvos[primeiro]);
        } else if (recebidos.data || recebidos.postoId) {
          toast.error(recebidos.data ?? recebidos.postoId);
        }
      } else {
        toast.error(resultado.mensagem);
      }

      return resultado;
    },
    estadoInicialLancamento,
  );

  function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    // A mesma conferencia da action, para nao gastar uma ida ao servidor com o
    // obvio — e para levar o foco ao primeiro campo que falta.
    const faltando: Erros = {};

    if (!pessoa) faltando.pessoa = "Escolha a pessoa";
    if (!localId) faltando.localId = "Escolha o local";
    if (!entradaLida) faltando.entrada = entrada.trim() ? "Horário inválido" : "Informe a entrada";
    if (!saidaLida) faltando.saida = saida.trim() ? "Horário inválido" : "Informe a saída";
    if (entradaLida && saidaLida && entradaLida === saidaLida) {
      faltando.saida = "A saída não pode ser igual à entrada";
    }

    if (excecao) {
      if (!tipo) {
        faltando.tipoId = "Escolha o tipo de exceção";
      } else if (comportamento === "cobertura" && !contraparte) {
        faltando.contraparte = contraparteTexto.trim()
          ? "Escolha quem faltou na lista"
          : "Informe quem faltou";
      } else if (comportamento === "troca" && !contraparte && !origemId) {
        faltando.contraparte = "Informe com quem trocou ou de qual posto veio";
      }

      if (pedeContraparte && contraparte && pessoa && contraparte.valor === pessoa.valor) {
        faltando.contraparte =
          comportamento === "cobertura"
            ? "Quem faltou não pode ser quem está cobrindo"
            : "A pessoa não pode trocar com ela mesma";
      }
    }

    const primeiro = ORDEM_DOS_CAMPOS.find((campo) => faltando[campo]);

    if (primeiro) {
      setErros(faltando);
      focar(alvos[primeiro]);
      return;
    }

    if (entradaLida) setEntrada(entradaLida);
    if (saidaLida) setSaida(saidaLida);

    const formData = new FormData();
    formData.set("id", editandoId ?? "");
    formData.set("data", data);
    formData.set("postoId", postoId);
    formData.set("pessoa", pessoa?.valor ?? "");
    formData.set("localId", localId ?? "");
    formData.set("entrada", entradaLida ?? "");
    formData.set("saida", saidaLida ?? "");
    formData.set("excecao", excecao ? "1" : "");

    if (excecao) {
      formData.set("tipoId", tipoId);
      formData.set("contraparte", pedeContraparte ? (contraparte?.valor ?? "") : "");
      formData.set("postoOrigemId", pedeOrigem ? (origemId ?? "") : "");
      formData.set("observacao", observacao);
    }

    setConflitos(null);
    ultimoEnvio.current = formData;
    iniciarEnvio(() => enviar(formData));
  }

  function confirmarConflito() {
    const anterior = ultimoEnvio.current;

    if (!anterior) {
      return;
    }

    const formData = new FormData();
    anterior.forEach((valor, chave) => formData.set(chave, valor));
    formData.set("confirmarConflito", "1");
    iniciarEnvio(() => enviar(formData));
  }

  const prefixo = editandoId ? `efetivo-${editandoId}` : "efetivo-novo";

  return (
    <form
      onSubmit={aoEnviar}
      onKeyDown={(evento) => {
        // Esc dentro de uma lista aberta so fecha a lista (a caixa o consome);
        // aqui chega o Esc de quem quer sair da linha.
        if (evento.key === "Escape" && !conflitos && !evento.defaultPrevented) {
          aoFechar();
        }
      }}
      className="border-primary/30 bg-primary/5 space-y-3 rounded-md border p-3"
      noValidate
    >
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_4.5rem_4.5rem_auto_auto] items-start gap-2">
        <Campo id={`${prefixo}-pessoa`} rotulo="Pessoa" erro={erros.pessoa}>
          <CampoPessoaDoEfetivo
            ref={campoPessoa}
            id={`${prefixo}-pessoa`}
            texto={pessoaTexto}
            pessoa={pessoa}
            aoDigitar={(texto) => {
              setPessoaTexto(texto);
              setPessoa(null);
            }}
            aoEscolher={escolherPessoa}
            aoErro={(mensagem) => {
              setErros((atuais) => ({ ...atuais, pessoa: mensagem }));
              focar(campoPessoa);
            }}
            permitirFreelancer
            invalido={Boolean(erros.pessoa)}
            descritoPor={erros.pessoa ? `${prefixo}-pessoa-erro` : undefined}
            autoFocus
          />
        </Campo>

        <Campo id={`${prefixo}-local`} rotulo="Local" erro={erros.localId}>
          <CaixaDeBusca
            ref={campoLocal}
            id={`${prefixo}-local`}
            texto={localTexto}
            aoDigitar={(texto) => {
              setLocalTexto(texto);
              setLocalId(null);
            }}
            opcoes={opcoesDeLocal}
            aoEscolher={escolherLocal}
            aviso={opcoesDeLocal.length === 0 ? "Nenhum local ativo com este nome" : null}
            abrirAoFocar
            placeholder="Portaria, Ronda…"
            invalido={Boolean(erros.localId)}
            descritoPor={erros.localId ? `${prefixo}-local-erro` : undefined}
          />
        </Campo>

        <Campo id={`${prefixo}-entrada`} rotulo="Entrada" erro={erroEntrada}>
          <Input
            ref={campoEntrada}
            id={`${prefixo}-entrada`}
            value={entrada}
            onChange={(evento) => {
              setEntrada(evento.target.value);
              setErros((atuais) => ({ ...atuais, entrada: undefined }));
            }}
            onBlur={() => normalizarHora("entrada")}
            onFocus={(evento) => evento.target.select()}
            placeholder="07"
            inputMode="numeric"
            autoComplete="off"
            className="bg-background text-center tabular-nums"
            aria-invalid={Boolean(erroEntrada)}
            aria-describedby={erroEntrada ? `${prefixo}-entrada-erro` : undefined}
          />
        </Campo>

        <Campo id={`${prefixo}-saida`} rotulo="Saída" erro={erroSaida}>
          <Input
            ref={campoSaida}
            id={`${prefixo}-saida`}
            value={saida}
            onChange={(evento) => {
              setSaida(evento.target.value);
              setErros((atuais) => ({ ...atuais, saida: undefined }));
            }}
            onBlur={() => normalizarHora("saida")}
            onFocus={(evento) => evento.target.select()}
            placeholder="19"
            inputMode="numeric"
            autoComplete="off"
            className="bg-background text-center tabular-nums"
            aria-invalid={Boolean(erroSaida)}
            aria-describedby={erroSaida ? `${prefixo}-saida-erro` : undefined}
          />
        </Campo>

        <div className="flex h-7 items-center gap-1.5 self-end pb-px">
          <Checkbox
            id={`${prefixo}-excecao`}
            checked={excecao}
            onCheckedChange={(marcada) => alternarExcecao(marcada === true)}
            onKeyDown={enviarComEnter}
          />
          <Label htmlFor={`${prefixo}-excecao`}>Exceção</Label>
        </div>

        {/* Depois da excecao, e nao ao lado da saida: e a ordem do Tab. Saida,
            Tab, Espaco marca a excecao; com o botao no meio, o Espaco
            adicionaria sem ela. */}
        <div className="flex items-center gap-1 self-end">
          <Button type="submit" size="sm" disabled={enviando}>
            {enviando ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
            {editandoId ? "Salvar" : "Adicionar"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={aoFechar}
            aria-label="Fechar"
          >
            <X aria-hidden />
          </Button>
        </div>
      </div>

      {excecao ? (
        <div className="bg-background flex flex-wrap items-start gap-3 rounded-md border px-3 py-2">
          <div className="w-52">
            <Campo id={`${prefixo}-tipo`} rotulo="Tipo" erro={erros.tipoId}>
              <NativeSelect
                ref={campoTipo}
                id={`${prefixo}-tipo`}
                value={tipoId}
                onChange={(evento) => {
                  setTipoId(evento.target.value);
                  // Os detalhes sao de um tipo: o de cobertura nao serve a troca.
                  setContraparteTexto("");
                  setContraparte(null);
                  setOrigemTexto("");
                  setOrigemId(null);
                  setErros((atuais) => ({
                    ...atuais,
                    tipoId: undefined,
                    contraparte: undefined,
                    postoOrigemId: undefined,
                  }));
                }}
                onKeyDown={enviarComEnter}
                aria-invalid={Boolean(erros.tipoId)}
              >
                <option value="" disabled>
                  Escolha…
                </option>
                {tipos.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.rotulo}
                    {item.ativo ? "" : " (inativo)"}
                  </option>
                ))}
              </NativeSelect>
            </Campo>
          </div>

          {pedeContraparte ? (
            <div className="w-64">
              <Campo
                id={`${prefixo}-contraparte`}
                rotulo={comportamento === "cobertura" ? "Quem faltou" : "Com quem"}
                erro={erros.contraparte}
              >
                <CampoPessoaDoEfetivo
                  ref={campoContraparte}
                  id={`${prefixo}-contraparte`}
                  texto={contraparteTexto}
                  pessoa={contraparte}
                  aoDigitar={(texto) => {
                    setContraparteTexto(texto);
                    setContraparte(null);
                  }}
                  aoEscolher={(escolhida) => {
                    setContraparte(escolhida);
                    setContraparteTexto(nomeParaExibir(escolhida.nome));
                    setErros((atuais) => ({ ...atuais, contraparte: undefined }));
                    focar(pedeOrigem ? campoOrigem : campoObservacao);
                  }}
                  aoErro={(mensagem) =>
                    setErros((atuais) => ({ ...atuais, contraparte: mensagem }))
                  }
                  placeholder={comportamento === "troca" ? "Opcional" : "Nome ou matrícula"}
                  invalido={Boolean(erros.contraparte)}
                  descritoPor={erros.contraparte ? `${prefixo}-contraparte-erro` : undefined}
                />
              </Campo>
            </div>
          ) : null}

          {pedeOrigem ? (
            <div className="w-56">
              <Campo id={`${prefixo}-origem`} rotulo="De que posto" erro={erros.postoOrigemId}>
                <CaixaDeBusca
                  ref={campoOrigem}
                  id={`${prefixo}-origem`}
                  texto={origemTexto}
                  aoDigitar={(texto) => {
                    setOrigemTexto(texto);
                    setOrigemId(null);
                  }}
                  opcoes={opcoesDeOrigem}
                  aoEscolher={(opcao) => {
                    const posto = postos.find((item) => item.id === opcao.valor);
                    setOrigemId(opcao.valor);
                    setOrigemTexto(posto ? rotuloDoPosto(posto) : opcao.rotulo);
                    setErros((atuais) => ({
                      ...atuais,
                      contraparte: undefined,
                      postoOrigemId: undefined,
                    }));
                    focar(campoObservacao);
                  }}
                  aviso={opcoesDeOrigem.length === 0 ? "Nenhum outro posto ativo" : null}
                  placeholder="Opcional"
                  invalido={Boolean(erros.postoOrigemId)}
                />
              </Campo>
            </div>
          ) : null}

          {tipo ? (
            <div className="min-w-48 flex-1">
              <Campo id={`${prefixo}-observacao`} rotulo="Observação" erro={erros.observacao}>
                <Input
                  ref={campoObservacao}
                  id={`${prefixo}-observacao`}
                  value={observacao}
                  onChange={(evento) => setObservacao(evento.target.value)}
                  placeholder="Opcional"
                  maxLength={280}
                  autoComplete="off"
                />
              </Campo>
            </div>
          ) : null}
        </div>
      ) : null}

      {conflitos ? (
        <AvisoDeConflito
          conflitos={conflitos}
          aoConfirmar={confirmarConflito}
          aoCorrigir={() => {
            setConflitos(null);
            focar(campoEntrada);
          }}
          enviando={enviando}
        />
      ) : null}

      <p
        className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
        aria-live="polite"
      >
        <span>
          <Tecla>Tab</Tecla> próximo campo
        </span>
        <span>
          <Tecla>Enter</Tecla> {editandoId ? "salva" : "adiciona e volta para a pessoa"}
        </span>
        <span>
          <Tecla>Esc</Tecla> fecha
        </span>
        {duracao ? <span className="ml-auto">Turno de {duracao}</span> : null}
      </p>
    </form>
  );
}

function Campo({
  id,
  rotulo,
  erro,
  children,
}: {
  id: string;
  rotulo: string;
  erro?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-1")}>
      <Label htmlFor={id} className="text-muted-foreground text-xs font-normal">
        {rotulo}
      </Label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} className="text-destructive text-xs">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
