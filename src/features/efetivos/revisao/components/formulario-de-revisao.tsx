"use client";

import { LoaderCircle, MessageSquare, Plus, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Fragment,
  startTransition,
  useActionState,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { AvisoDeConflito } from "@/features/efetivos/components/aviso-de-conflito";
import { CaixaDeBusca } from "@/features/efetivos/components/caixa-de-busca";
import {
  CampoPessoaDoEfetivo,
  type PessoaEscolhida,
} from "@/features/efetivos/components/campo-pessoa-do-efetivo";
import { interpretarHora } from "@/features/efetivos/horario";
import { confirmarRelatorio } from "@/features/efetivos/revisao/actions";
import { normalizarTexto } from "@/features/efetivos/revisao/sugestoes";
import {
  ROTA_REVISAO,
  estadoInicialRevisao,
  hrefDoRelatorio,
  type LinhaDaRevisao,
  type OpcoesDaRevisao,
  type RelatorioParaRevisar,
  type RevisaoState,
} from "@/features/efetivos/revisao/types";
import { COR_DO_COMPORTAMENTO } from "@/features/efetivos/types";
import { nomeParaExibir } from "@/lib/nome";
import { cn } from "@/lib/utils";

/** A linha no estado da tela: o que veio do servidor mais o texto dos campos de busca. */
type LinhaNaTela = LinhaDaRevisao & {
  textoPessoa: string;
  textoLocal: string;
  textoContraparte: string;
};

/** Celula preenchida pela tela, e nao casada pela leitura: borda tracejada azul. */
const CELULA_SUGERIDA =
  "[&_input]:border-dashed [&_input]:border-primary/50 [&_input]:bg-primary/5 [&_select]:border-dashed [&_select]:border-primary/50 [&_select]:bg-primary/5";

/** Celula sem correspondencia no cadastro: e ela que impede confirmar. */
const CELULA_SEM_CORRESPONDENCIA = "[&_input]:border-aviso [&_input]:bg-aviso/10";

function naTela(linha: LinhaDaRevisao, opcoes: OpcoesDaRevisao): LinhaNaTela {
  const local = opcoes.locais.find((item) => item.id === linha.localId);

  return {
    ...linha,
    textoPessoa: linha.pessoa ? nomeParaExibir(linha.pessoa.nome) : linha.pessoaTexto,
    textoLocal: local?.nome ?? linha.localTexto ?? "",
    textoContraparte: linha.contraparte
      ? nomeParaExibir(linha.contraparte.nome)
      : (linha.contraparteTexto ?? ""),
  };
}

let contadorDeLinhas = 0;

function linhaNova(opcoes: OpcoesDaRevisao, pessoa: PessoaEscolhida | null = null, nome = "") {
  contadorDeLinhas += 1;

  return naTela(
    {
      chave: `nova-${contadorDeLinhas}`,
      extraidoId: null,
      incluir: true,
      pessoa,
      pessoaTexto: nome,
      possiveis: 0,
      possivelFreelancer: false,
      localId: "",
      localTexto: null,
      vaga: null,
      entrada: "",
      saida: "",
      escala: null,
      tipoId: "",
      excecaoLida: null,
      contraparte: null,
      contraparteTexto: null,
      postoOrigemId: "",
      observacao: "",
      confianca: null,
      jaLancada: false,
      lancado: false,
      sugerido: { pessoa: false, local: false, contraparte: false, tipo: false },
      notas: [],
    },
    opcoes,
  );
}

function plural(quantidade: number, um: string, varios: string) {
  return `${quantidade} ${quantidade === 1 ? um : varios}`;
}

/**
 * O relatorio extraido como formulario: posto e data numa linha e a tabela,
 * uma linha por pessoa, ja preenchida com o que o Claude leu e o que o portal
 * sugeriu. O rodape fixo diz o que vai ser lancado.
 *
 * O envio monta o `FormData` a mao (`onSubmit` + `startTransition`), como nas
 * movimentacoes: as linhas moram no estado da tela, e o React nao reseta nada
 * depois da action — a recusa deixa tudo como estava, com o erro na linha.
 */
export function FormularioDeRevisao({
  relatorio,
  opcoes,
}: {
  relatorio: RelatorioParaRevisar;
  opcoes: OpcoesDaRevisao;
}) {
  const router = useRouter();

  const [postoId, setPostoId] = useState(relatorio.postoId);
  const [data, setData] = useState(relatorio.data);
  const [linhas, setLinhas] = useState<LinhaNaTela[]>(() =>
    relatorio.linhas.map((linha) => naTela(linha, opcoes)),
  );
  const [conflitosVistos, setConflitosVistos] = useState(0);

  const [estado, despachar, pendente] = useActionState(
    async (anterior: RevisaoState, dados: FormData) => {
      const resposta = await confirmarRelatorio(anterior, dados);

      if (resposta.status === "success") {
        toast.success(resposta.mensagem);
        router.push(resposta.destino ?? ROTA_REVISAO);
        // O contador do menu mora no layout, que a navegacao nao rele.
        router.refresh();
      } else if (!resposta.erros && !resposta.conflitos) {
        toast.error(resposta.mensagem);
      }

      return resposta;
    },
    estadoInicialRevisao,
  );

  const erros = estado.status === "error" ? estado.erros : undefined;
  const conflitos =
    estado.status === "error" && estado.conflitos && estado.versao !== conflitosVistos
      ? estado.conflitos
      : null;
  const marcadas = linhas.filter((linha) => linha.incluir);
  const semPessoa = marcadas.filter((linha) => !linha.pessoa).length;
  const jaLancadas = linhas.filter((linha) => linha.jaLancada).length;

  // O lider so vira botao quando ainda nao esta na tabela.
  const naTabela = new Set(linhas.flatMap((linha) => (linha.pessoa ? [linha.pessoa.valor] : [])));
  const lideresFora = relatorio.lideranca.filter(
    (lider) => !lider.pessoa || !naTabela.has(lider.pessoa.valor),
  );

  function alterar(chave: string, mudanca: Partial<LinhaNaTela>) {
    setLinhas((atuais) =>
      atuais.map((linha) => (linha.chave === chave ? { ...linha, ...mudanca } : linha)),
    );
  }

  function enviar(confirmarConflito: boolean) {
    const dados = new FormData();

    dados.set("relatorioId", relatorio.id);
    dados.set("postoId", postoId);
    dados.set("data", data);
    dados.set(
      "linhas",
      JSON.stringify(
        marcadas.map((linha) => ({
          chave: linha.chave,
          nome: linha.pessoa?.nome ?? linha.textoPessoa,
          extraidoId: linha.extraidoId,
          pessoa: linha.pessoa?.valor ?? "",
          localId: linha.localId,
          entrada: linha.entrada,
          saida: linha.saida,
          tipoId: linha.tipoId || null,
          contraparte: linha.contraparte?.valor ?? null,
          postoOrigemId: linha.postoOrigemId || null,
          observacao: linha.observacao,
        })),
      ),
    );

    if (confirmarConflito) {
      dados.set("confirmarConflito", "1");
    }

    startTransition(() => despachar(dados));
  }

  function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    enviar(false);
  }

  const notaDoPosto = relatorio.postoSugerido
    ? `Sugerido pela tela${relatorio.postoTexto ? `: a mensagem diz "${relatorio.postoTexto}"` : ""}`
    : relatorio.postoTexto && !postoId
      ? `A mensagem diz "${relatorio.postoTexto}"`
      : null;

  return (
    <form onSubmit={aoEnviar} className="min-w-0 flex-1">
      <fieldset disabled={pendente} className="space-y-5">
        <div className="flex flex-wrap items-start gap-4">
          <Campo id="revisao-posto" rotulo="Posto" erro={erros?.postoId} nota={notaDoPosto}>
            <NativeSelect
              id="revisao-posto"
              value={postoId}
              onChange={(evento) => setPostoId(evento.target.value)}
              aria-invalid={Boolean(erros?.postoId)}
              className={cn("w-80", relatorio.postoSugerido && postoId && CELULA_SUGERIDA)}
              required
            >
              <option value="" disabled>
                Escolha o posto…
              </option>
              {opcoes.postos.map((posto) => (
                <option key={posto.id} value={posto.id}>
                  {posto.codigo} · {nomeParaExibir(posto.nome)}
                </option>
              ))}
            </NativeSelect>
          </Campo>

          <Campo
            id="revisao-data"
            rotulo="Data"
            erro={erros?.data}
            nota={relatorio.dataInferida ? "A mensagem não diz a data: é a do envio" : null}
          >
            <Input
              id="revisao-data"
              type="date"
              value={data}
              onChange={(evento) => setData(evento.target.value)}
              aria-invalid={Boolean(erros?.data)}
              className="w-40"
              required
            />
          </Campo>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="text-muted-foreground border-b text-left text-xs">
                <th className="w-8 pb-2 font-normal">
                  <span className="sr-only">Lançar</span>
                </th>
                <th className="pb-2 font-normal">Pessoa</th>
                <th className="w-44 pb-2 font-normal">Local</th>
                <th className="w-20 pb-2 font-normal">Entrada</th>
                <th className="w-20 pb-2 font-normal">Saída</th>
                <th className="w-60 pb-2 font-normal">Exceção</th>
                <th className="w-8 pb-2">
                  <span className="sr-only">Remover</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((linha) => (
                <LinhaDaTabela
                  key={linha.chave}
                  linha={linha}
                  opcoes={opcoes}
                  postoId={postoId}
                  erro={erros?.linhas?.[linha.chave]}
                  aoAlterar={(mudanca) => alterar(linha.chave, mudanca)}
                  aoRemover={
                    linha.extraidoId
                      ? null
                      : () =>
                          setLinhas((atuais) => atuais.filter((item) => item.chave !== linha.chave))
                  }
                />
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setLinhas((atuais) => [...atuais, linhaNova(opcoes)])}
          >
            <Plus aria-hidden />
            Adicionar linha
          </Button>
          {lideresFora.map((lider) => (
            <Button
              key={`${lider.papel}:${lider.nome}`}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                setLinhas((atuais) => [...atuais, linhaNova(opcoes, lider.pessoa, lider.nome)])
              }
            >
              <UserPlus aria-hidden />
              Lançar o {lider.papel.toLowerCase()}{" "}
              {nomeParaExibir(lider.pessoa?.nome ?? lider.nome)}
            </Button>
          ))}
        </div>

        <Legenda />
      </fieldset>

      {conflitos ? (
        <div className="mt-5">
          <AvisoDeConflito
            conflitos={conflitos}
            enviando={pendente}
            rotuloConfirmar="Confirmar mesmo assim"
            aoConfirmar={() => enviar(true)}
            aoCorrigir={() => setConflitosVistos(estado.versao ?? 0)}
          />
        </div>
      ) : null}

      <div className="bg-background sticky bottom-0 mt-5 flex flex-wrap items-center gap-3 border-t py-3">
        <p className="text-muted-foreground text-sm">
          {marcadas.length} de {linhas.length} {linhas.length === 1 ? "marcada" : "marcadas"}
          {semPessoa > 0 ? (
            <span className="text-aviso">
              {" "}
              · {plural(semPessoa, "sem pessoa escolhida", "sem pessoa escolhida")}
            </span>
          ) : null}
          {jaLancadas > 0 ? ` · ${plural(jaLancadas, "já lançada", "já lançadas")}` : null}
        </p>
        {estado.status === "error" && (estado.erros?.linhas || estado.erros?.postoId) ? (
          <p className="text-destructive text-sm" role="alert">
            {estado.mensagem}
          </p>
        ) : null}
        <div className="ml-auto flex items-center gap-2">
          {relatorio.fila?.proximoId ? (
            <Button asChild variant="ghost">
              <Link href={hrefDoRelatorio(relatorio.fila.proximoId)}>Pular</Link>
            </Button>
          ) : null}
          <Button type="submit" disabled={pendente || marcadas.length === 0}>
            {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
            Confirmar {plural(marcadas.length, "lançamento", "lançamentos")}
          </Button>
        </div>
      </div>
    </form>
  );
}

function LinhaDaTabela({
  linha,
  opcoes,
  postoId,
  erro,
  aoAlterar,
  aoRemover,
}: {
  linha: LinhaNaTela;
  opcoes: OpcoesDaRevisao;
  postoId: string;
  erro?: string;
  aoAlterar: (mudanca: Partial<LinhaNaTela>) => void;
  aoRemover: (() => void) | null;
}) {
  const id = `revisao-${linha.chave}`;
  const tipo = opcoes.tipos.find((item) => item.id === linha.tipoId) ?? null;
  const pedeContraparte = tipo?.comportamento === "cobertura" || tipo?.comportamento === "troca";
  const pedeOrigem = tipo?.comportamento === "troca";
  const pendente = linha.incluir && !linha.pessoa;
  const temSublinha = Boolean(tipo) || linha.notas.length > 0 || Boolean(erro);

  function normalizar(campo: "entrada" | "saida") {
    const hora = interpretarHora(linha[campo]);

    if (hora && hora !== linha[campo]) {
      aoAlterar({ [campo]: hora });
    }
  }

  // Com o local escolhido, a lista mostra todos; digitando, so os que casam.
  const procurado = linha.localId ? "" : normalizarTexto(linha.textoLocal);
  const locais = opcoes.locais
    .filter((local) => !procurado || normalizarTexto(local.nome).includes(procurado))
    .map((local) => ({ valor: local.id, rotulo: local.nome }));

  const lido = [
    linha.pessoaTexto ? `"${linha.pessoaTexto}"` : null,
    linha.localTexto ? `${linha.localTexto}${linha.vaga ? ` (vaga ${linha.vaga})` : ""}` : null,
    linha.escala,
  ].filter(Boolean);

  return (
    <Fragment>
      <tr
        className={cn(
          "align-top",
          !temSublinha && "border-b",
          !linha.incluir && "opacity-50",
          pendente && "bg-aviso/5",
        )}
      >
        <td
          className={cn(
            "py-2 pr-2 pl-1",
            pendente && "shadow-[inset_2px_0_0_var(--color-aviso)]",
            erro && "shadow-[inset_2px_0_0_var(--color-destructive)]",
          )}
        >
          <Checkbox
            id={`${id}-incluir`}
            checked={linha.incluir}
            onCheckedChange={(marcada) => aoAlterar({ incluir: marcada === true })}
            aria-label={`Lançar ${linha.pessoa?.nome ?? linha.textoPessoa ?? "esta linha"}`}
            className="mt-1.5"
          />
        </td>

        <td className="py-2 pr-2">
          <div
            className={cn(
              linha.sugerido.pessoa && linha.pessoa && CELULA_SUGERIDA,
              pendente && CELULA_SEM_CORRESPONDENCIA,
            )}
            title={linha.sugerido.pessoa ? "Sugerida pela tela, pelo nome" : undefined}
          >
            <CampoPessoaDoEfetivo
              id={`${id}-pessoa`}
              texto={linha.textoPessoa}
              pessoa={linha.pessoa}
              aoDigitar={(texto) => aoAlterar({ textoPessoa: texto, pessoa: null })}
              aoEscolher={(pessoa) =>
                aoAlterar({
                  pessoa,
                  textoPessoa: nomeParaExibir(pessoa.nome),
                  sugerido: { ...linha.sugerido, pessoa: false },
                })
              }
              aoErro={(mensagem) => toast.error(mensagem)}
              permitirFreelancer
              invalido={pendente}
            />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs">
            {pendente ? (
              <span className="text-aviso">
                {linha.possiveis > 1
                  ? `Escolher… ${linha.possiveis} possíveis`
                  : linha.possivelFreelancer
                    ? "Fora do cadastro: possível freelancer"
                    : "Sem correspondência no cadastro"}
              </span>
            ) : null}
            {linha.extraidoId && lido.length > 0 ? (
              <span className="text-muted-foreground inline-flex min-w-0 items-center gap-1">
                <MessageSquare aria-hidden className="size-3 shrink-0" />
                <span className="truncate">{lido.join(" · ")}</span>
              </span>
            ) : null}
            {linha.extraidoId ? null : (
              <span className="text-muted-foreground">Acrescentada na revisão</span>
            )}
            {linha.confianca === "baixa" ? (
              <span className="text-aviso">· leitura incerta</span>
            ) : null}
            {linha.jaLancada ? (
              <span className="bg-muted text-foreground rounded-sm px-1.5">Já lançado</span>
            ) : null}
          </p>
        </td>

        <td className="py-2 pr-2">
          <div
            className={cn(
              linha.sugerido.local && linha.localId && CELULA_SUGERIDA,
              linha.incluir && !linha.localId && CELULA_SEM_CORRESPONDENCIA,
            )}
          >
            <CaixaDeBusca
              id={`${id}-local`}
              texto={linha.textoLocal}
              aoDigitar={(texto) => aoAlterar({ textoLocal: texto, localId: "" })}
              opcoes={locais}
              aoEscolher={(opcao) =>
                aoAlterar({
                  localId: opcao.valor,
                  textoLocal: opcao.rotulo,
                  sugerido: { ...linha.sugerido, local: false },
                })
              }
              aviso={locais.length === 0 ? "Nenhum local ativo com este nome" : null}
              abrirAoFocar
              placeholder="Local"
              invalido={linha.incluir && !linha.localId}
            />
          </div>
        </td>

        <td className="py-2 pr-2">
          <Input
            id={`${id}-entrada`}
            aria-label="Entrada"
            value={linha.entrada}
            onChange={(evento) => aoAlterar({ entrada: evento.target.value })}
            onBlur={() => normalizar("entrada")}
            placeholder="07"
            inputMode="numeric"
            autoComplete="off"
            className="text-center tabular-nums"
            aria-invalid={linha.incluir && !interpretarHora(linha.entrada)}
          />
        </td>

        <td className="py-2 pr-2">
          <Input
            id={`${id}-saida`}
            aria-label="Saída"
            value={linha.saida}
            onChange={(evento) => aoAlterar({ saida: evento.target.value })}
            onBlur={() => normalizar("saida")}
            placeholder="19"
            inputMode="numeric"
            autoComplete="off"
            className="text-center tabular-nums"
            aria-invalid={linha.incluir && !interpretarHora(linha.saida)}
          />
        </td>

        <td className="py-2 pr-2">
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className={cn(
                "size-2 shrink-0 rounded-[2px]",
                tipo ? COR_DO_COMPORTAMENTO[tipo.comportamento] : "bg-transparent",
              )}
            />
            <div
              className={cn("min-w-0 flex-1", linha.sugerido.tipo && tipo && CELULA_SUGERIDA)}
              title={linha.excecaoLida ? `Na mensagem: ${linha.excecaoLida}` : undefined}
            >
              <NativeSelect
                id={`${id}-tipo`}
                aria-label="Exceção"
                value={linha.tipoId}
                onChange={(evento) =>
                  // Os detalhes sao de um tipo: o de cobertura nao serve a troca.
                  aoAlterar({
                    tipoId: evento.target.value,
                    contraparte: null,
                    textoContraparte: "",
                    postoOrigemId: "",
                    sugerido: { ...linha.sugerido, tipo: false, contraparte: false },
                  })
                }
              >
                <option value="">Sem exceção</option>
                {opcoes.tipos.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.rotulo}
                  </option>
                ))}
              </NativeSelect>
            </div>
          </div>
        </td>

        <td className="py-2">
          {aoRemover ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={aoRemover}
              aria-label="Remover linha"
            >
              <X aria-hidden />
            </Button>
          ) : null}
        </td>
      </tr>

      {temSublinha ? (
        <tr className={cn("border-b", !linha.incluir && "opacity-50", pendente && "bg-aviso/5")}>
          <td className={cn(pendente && "shadow-[inset_2px_0_0_var(--color-aviso)]")} />
          <td colSpan={6} className="pr-2 pb-2">
            <div className="space-y-2">
              {tipo ? (
                <div className="bg-muted/40 flex flex-wrap items-end gap-3 rounded-md border px-3 py-2">
                  {pedeContraparte ? (
                    <Detalhe
                      id={`${id}-contraparte`}
                      rotulo={tipo.comportamento === "cobertura" ? "Quem faltou" : "Com quem"}
                      className={cn(
                        "w-64",
                        linha.sugerido.contraparte && linha.contraparte && CELULA_SUGERIDA,
                      )}
                    >
                      <CampoPessoaDoEfetivo
                        id={`${id}-contraparte`}
                        texto={linha.textoContraparte}
                        pessoa={linha.contraparte}
                        aoDigitar={(texto) =>
                          aoAlterar({ textoContraparte: texto, contraparte: null })
                        }
                        aoEscolher={(pessoa) =>
                          aoAlterar({
                            contraparte: pessoa,
                            textoContraparte: nomeParaExibir(pessoa.nome),
                            sugerido: { ...linha.sugerido, contraparte: false },
                          })
                        }
                        aoErro={(mensagem) => toast.error(mensagem)}
                        placeholder={
                          tipo.comportamento === "troca" ? "Opcional" : "Nome ou matrícula"
                        }
                        invalido={
                          linha.incluir && tipo.comportamento === "cobertura" && !linha.contraparte
                        }
                      />
                    </Detalhe>
                  ) : null}

                  {pedeOrigem ? (
                    <Detalhe id={`${id}-origem`} rotulo="De que posto" className="w-36">
                      <NativeSelect
                        id={`${id}-origem`}
                        value={linha.postoOrigemId}
                        onChange={(evento) => aoAlterar({ postoOrigemId: evento.target.value })}
                      >
                        <option value="">Nenhum</option>
                        {opcoes.postos
                          .filter((posto) => posto.id !== postoId)
                          .map((posto) => (
                            <option key={posto.id} value={posto.id}>
                              {posto.codigo}
                            </option>
                          ))}
                      </NativeSelect>
                    </Detalhe>
                  ) : null}

                  <Detalhe id={`${id}-observacao`} rotulo="Observação" className="min-w-48 flex-1">
                    <Input
                      id={`${id}-observacao`}
                      value={linha.observacao}
                      onChange={(evento) => aoAlterar({ observacao: evento.target.value })}
                      placeholder="Opcional"
                      maxLength={280}
                      autoComplete="off"
                    />
                  </Detalhe>
                </div>
              ) : null}

              {linha.notas.length > 0 || erro ? (
                <ul className="space-y-0.5 text-xs">
                  {erro ? (
                    <li className="text-destructive" role="alert">
                      {erro}
                    </li>
                  ) : null}
                  {linha.notas.map((nota) => (
                    <li key={nota} className="text-aviso">
                      {nota}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}

/** As tres marcas de celula da tabela, para quem esquece o que cada uma quer dizer. */
function Legenda() {
  return (
    <p className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden
          className="border-primary/50 bg-primary/5 inline-block h-3 w-5 rounded-sm border border-dashed"
        />
        Sugerido pela tela
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden
          className="border-aviso bg-aviso/10 inline-block h-3 w-5 rounded-sm border"
        />
        Sem correspondência: escolha antes de confirmar
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="bg-muted inline-block h-3 w-5 rounded-sm border opacity-50" />
        Já lançado: vem desmarcado
      </span>
    </p>
  );
}

function Campo({
  id,
  rotulo,
  erro,
  nota,
  children,
}: {
  id: string;
  rotulo: string;
  erro?: string;
  nota?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} className="text-destructive text-xs">
          {erro}
        </p>
      ) : nota ? (
        <p className="text-muted-foreground text-xs">{nota}</p>
      ) : null}
    </div>
  );
}

function Detalhe({
  id,
  rotulo,
  className,
  children,
}: {
  id: string;
  rotulo: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      <Label htmlFor={id} className="text-muted-foreground text-xs font-normal">
        {rotulo}
      </Label>
      {children}
    </div>
  );
}
