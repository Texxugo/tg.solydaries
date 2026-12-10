"use client";

import { CheckCheck, LoaderCircle, Plus, Trash2, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { AvisoDeConflito } from "@/features/efetivos/components/aviso-de-conflito";
import {
  CampoPessoaDoEfetivo,
  type PessoaEscolhida,
} from "@/features/efetivos/components/campo-pessoa-do-efetivo";
import { interpretarHora } from "@/features/efetivos/horario";
import { CONFIANCAS } from "@/features/efetivos/extracao/types";
import { confirmarRelatorio, descartarRelatorio } from "@/features/efetivos/revisao/actions";
import {
  estadoInicialRevisao,
  type LinhaDaRevisao,
  type OpcoesDaRevisao,
  type RelatorioParaRevisar,
  type RevisaoState,
} from "@/features/efetivos/revisao/types";
import { cn } from "@/lib/utils";

/** A linha no estado da tela: o que veio do servidor mais o texto dos campos de busca. */
type LinhaNaTela = LinhaDaRevisao & { textoPessoa: string; textoContraparte: string };

function naTela(linha: LinhaDaRevisao): LinhaNaTela {
  return {
    ...linha,
    textoPessoa: linha.pessoa?.nome ?? linha.pessoaTexto,
    textoContraparte: linha.contraparte?.nome ?? linha.contraparteTexto ?? "",
  };
}

let contadorDeLinhas = 0;

function linhaNova(pessoa: PessoaEscolhida | null = null, nome = ""): LinhaNaTela {
  contadorDeLinhas += 1;

  return naTela({
    chave: `nova-${contadorDeLinhas}`,
    extraidoId: null,
    incluir: true,
    pessoa,
    pessoaTexto: nome,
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
  });
}

/**
 * O relatorio extraido como formulario: o cabecalho (posto e data) e uma linha
 * por pessoa, ja preenchida com o que o Claude leu e o que o portal sugeriu.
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
  const editavel = relatorio.status === "a_confirmar";

  const [postoId, setPostoId] = useState(relatorio.postoId);
  const [data, setData] = useState(relatorio.data);
  const [linhas, setLinhas] = useState<LinhaNaTela[]>(() => relatorio.linhas.map(naTela));
  const [conflitosVistos, setConflitosVistos] = useState(0);

  const [estado, despachar, pendente] = useActionState(
    async (anterior: RevisaoState, dados: FormData) => {
      const resposta = await confirmarRelatorio(anterior, dados);

      if (resposta.status === "success") {
        toast.success(resposta.mensagem);
        router.push(resposta.destino ?? "/efetivos/revisao");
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

  return (
    <form onSubmit={aoEnviar} className="space-y-5">
      <fieldset disabled={!editavel || pendente} className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_11rem]">
          <Campo
            id="revisao-posto"
            rotulo="Posto"
            erro={erros?.postoId}
            nota={
              relatorio.postoSugerido
                ? `Sugerido pelo portal${relatorio.postoTexto ? ` — a mensagem diz "${relatorio.postoTexto}"` : ""}`
                : relatorio.postoTexto && !postoId
                  ? `A mensagem diz "${relatorio.postoTexto}"`
                  : null
            }
          >
            <NativeSelect
              id="revisao-posto"
              value={postoId}
              onChange={(evento) => setPostoId(evento.target.value)}
              aria-invalid={Boolean(erros?.postoId)}
              required
            >
              <option value="" disabled>
                Escolha o posto...
              </option>
              {opcoes.postos.map((posto) => (
                <option key={posto.id} value={posto.id}>
                  {posto.codigo} — {posto.nome}
                </option>
              ))}
            </NativeSelect>
          </Campo>

          <Campo
            id="revisao-data"
            rotulo="Data"
            erro={erros?.data}
            nota={relatorio.dataInferida ? "A mensagem nao diz a data: e a do envio" : null}
          >
            <Input
              id="revisao-data"
              type="date"
              value={data}
              onChange={(evento) => setData(evento.target.value)}
              aria-invalid={Boolean(erros?.data)}
              required
            />
          </Campo>
        </div>

        <ol className="space-y-3">
          {linhas.map((linha, indice) => (
            <LinhaDoFormulario
              key={linha.chave}
              linha={linha}
              numero={indice + 1}
              opcoes={opcoes}
              postoId={postoId}
              erro={erros?.linhas?.[linha.chave]}
              aoAlterar={(mudanca) => alterar(linha.chave, mudanca)}
              aoRemover={
                linha.extraidoId
                  ? null
                  : () => setLinhas((atuais) => atuais.filter((item) => item.chave !== linha.chave))
              }
            />
          ))}
        </ol>

        {editavel ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLinhas((atuais) => [...atuais, linhaNova()])}
            >
              <Plus aria-hidden />
              Adicionar linha
            </Button>
            {relatorio.lideranca.map((lider) => (
              <Button
                key={`${lider.papel}:${lider.nome}`}
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setLinhas((atuais) => [...atuais, linhaNova(lider.pessoa, lider.nome)])
                }
              >
                <UserPlus aria-hidden />
                Lancar {lider.papel.toLowerCase()} {lider.nome}
              </Button>
            ))}
          </div>
        ) : null}
      </fieldset>

      {conflitos ? (
        <AvisoDeConflito
          conflitos={conflitos}
          enviando={pendente}
          rotuloConfirmar="Confirmar mesmo assim"
          aoConfirmar={() => enviar(true)}
          aoCorrigir={() => setConflitosVistos(estado.versao ?? 0)}
        />
      ) : null}

      {estado.status === "error" && (estado.erros?.linhas || estado.erros?.postoId) ? (
        <p className="text-destructive text-sm" role="alert">
          {estado.mensagem}
        </p>
      ) : null}

      {editavel ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <Descartar relatorioId={relatorio.id} />
          <Button type="submit" disabled={pendente || marcadas.length === 0}>
            {pendente ? <LoaderCircle className="animate-spin" /> : <CheckCheck aria-hidden />}
            Confirmar {marcadas.length} {marcadas.length === 1 ? "lancamento" : "lancamentos"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function LinhaDoFormulario({
  linha,
  numero,
  opcoes,
  postoId,
  erro,
  aoAlterar,
  aoRemover,
}: {
  linha: LinhaNaTela;
  numero: number;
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

  function normalizar(campo: "entrada" | "saida") {
    const hora = interpretarHora(linha[campo]);

    if (hora && hora !== linha[campo]) {
      aoAlterar({ [campo]: hora });
    }
  }

  const leitura = [
    linha.pessoaTexto ? `"${linha.pessoaTexto}"` : null,
    linha.localTexto ? `${linha.localTexto}${linha.vaga ? ` (vaga ${linha.vaga})` : ""}` : null,
    linha.escala,
    linha.excecaoLida,
    linha.confianca ? `confianca ${CONFIANCAS[linha.confianca].toLowerCase()}` : null,
  ].filter(Boolean);

  return (
    <li
      className={cn(
        "bg-card space-y-3 rounded-xl border p-3",
        !linha.incluir && "opacity-60",
        erro && "border-destructive",
        linha.confianca === "baixa" && linha.incluir && !erro && "border-amber-500/60",
      )}
    >
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Checkbox
          id={`${id}-incluir`}
          checked={linha.incluir}
          onCheckedChange={(marcada) => aoAlterar({ incluir: marcada === true })}
        />
        <Label htmlFor={`${id}-incluir`} className="font-medium">
          {numero}. {linha.incluir ? "Lancar" : "Nao lancar"}
        </Label>
        {linha.extraidoId ? (
          <span className="text-muted-foreground">
            {leitura.length ? `Na mensagem: ${leitura.join(" · ")}` : "Lido da mensagem"}
          </span>
        ) : (
          <Badge variant="outline">Acrescentada na revisao</Badge>
        )}
        {aoRemover ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="ml-auto"
            onClick={aoRemover}
            aria-label="Remover linha"
          >
            <X aria-hidden />
          </Button>
        ) : null}
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_6rem_6rem_minmax(0,1.3fr)]">
        <Campo
          id={`${id}-pessoa`}
          rotulo="Pessoa"
          nota={linha.sugerido.pessoa ? "Sugerida pelo nome" : null}
        >
          <CampoPessoaDoEfetivo
            id={`${id}-pessoa`}
            texto={linha.textoPessoa}
            pessoa={linha.pessoa}
            aoDigitar={(texto) => aoAlterar({ textoPessoa: texto, pessoa: null })}
            aoEscolher={(pessoa) =>
              aoAlterar({
                pessoa,
                textoPessoa: pessoa.nome,
                sugerido: { ...linha.sugerido, pessoa: false },
              })
            }
            aoErro={(mensagem) => toast.error(mensagem)}
            permitirFreelancer
            invalido={linha.incluir && !linha.pessoa}
          />
        </Campo>

        <Campo
          id={`${id}-local`}
          rotulo="Local"
          nota={linha.sugerido.local ? "Sugerido pelo nome" : null}
        >
          <NativeSelect
            id={`${id}-local`}
            value={linha.localId}
            onChange={(evento) =>
              aoAlterar({
                localId: evento.target.value,
                sugerido: { ...linha.sugerido, local: false },
              })
            }
            aria-invalid={linha.incluir && !linha.localId}
          >
            <option value="" disabled>
              {linha.localTexto ? `"${linha.localTexto}"...` : "Escolha..."}
            </option>
            {opcoes.locais.map((local) => (
              <option key={local.id} value={local.id}>
                {local.nome}
              </option>
            ))}
          </NativeSelect>
        </Campo>

        <Campo id={`${id}-entrada`} rotulo="Entrada">
          <Input
            id={`${id}-entrada`}
            value={linha.entrada}
            onChange={(evento) => aoAlterar({ entrada: evento.target.value })}
            onBlur={() => normalizar("entrada")}
            placeholder="07"
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={linha.incluir && !interpretarHora(linha.entrada)}
          />
        </Campo>

        <Campo id={`${id}-saida`} rotulo="Saida">
          <Input
            id={`${id}-saida`}
            value={linha.saida}
            onChange={(evento) => aoAlterar({ saida: evento.target.value })}
            onBlur={() => normalizar("saida")}
            placeholder="19"
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={linha.incluir && !interpretarHora(linha.saida)}
          />
        </Campo>

        <Campo
          id={`${id}-tipo`}
          rotulo="Excecao"
          nota={linha.sugerido.tipo ? "Sugerida pela leitura" : null}
        >
          <NativeSelect
            id={`${id}-tipo`}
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
            <option value="">Sem excecao</option>
            {opcoes.tipos.map((item) => (
              <option key={item.id} value={item.id}>
                {item.rotulo}
              </option>
            ))}
          </NativeSelect>
        </Campo>
      </div>

      {tipo ? (
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,2fr)]">
          {pedeContraparte ? (
            <Campo
              id={`${id}-contraparte`}
              rotulo={tipo.comportamento === "cobertura" ? "Quem faltou" : "Trocou com"}
              nota={
                linha.sugerido.contraparte
                  ? "Sugerida pelo nome"
                  : linha.contraparteTexto && !linha.contraparte
                    ? `A mensagem diz "${linha.contraparteTexto}"`
                    : null
              }
            >
              <CampoPessoaDoEfetivo
                id={`${id}-contraparte`}
                texto={linha.textoContraparte}
                pessoa={linha.contraparte}
                aoDigitar={(texto) => aoAlterar({ textoContraparte: texto, contraparte: null })}
                aoEscolher={(pessoa) =>
                  aoAlterar({
                    contraparte: pessoa,
                    textoContraparte: pessoa.nome,
                    sugerido: { ...linha.sugerido, contraparte: false },
                  })
                }
                aoErro={(mensagem) => toast.error(mensagem)}
                placeholder={tipo.comportamento === "troca" ? "Opcional" : "Nome ou matricula"}
                invalido={linha.incluir && tipo.comportamento === "cobertura" && !linha.contraparte}
              />
            </Campo>
          ) : null}

          {pedeOrigem ? (
            <Campo id={`${id}-origem`} rotulo="Veio do posto">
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
            </Campo>
          ) : null}

          <Campo id={`${id}-observacao`} rotulo="Observacao">
            <Input
              id={`${id}-observacao`}
              value={linha.observacao}
              onChange={(evento) => aoAlterar({ observacao: evento.target.value })}
              placeholder="Opcional"
              maxLength={280}
              autoComplete="off"
            />
          </Campo>
        </div>
      ) : null}

      {linha.notas.length > 0 || erro ? (
        <ul className="space-y-0.5 text-sm">
          {erro ? (
            <li className="text-destructive" role="alert">
              {erro}
            </li>
          ) : null}
          {linha.notas.map((nota) => (
            <li key={nota} className="text-amber-700 dark:text-amber-400">
              {nota}
            </li>
          ))}
        </ul>
      ) : null}
    </li>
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
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} className="text-destructive text-sm">
          {erro}
        </p>
      ) : nota ? (
        <p className="text-muted-foreground text-xs">{nota}</p>
      ) : null}
    </div>
  );
}

/** Descartar pede segundo clique: o relatorio sai da fila sem lancar nada. */
function Descartar({ relatorioId }: { relatorioId: string }) {
  const router = useRouter();
  const [confirmando, setConfirmando] = useState(false);
  const [, despachar, pendente] = useActionState(
    async (anterior: RevisaoState, dados: FormData) => {
      const resposta = await descartarRelatorio(anterior, dados);

      if (resposta.status === "success") {
        toast.success(resposta.mensagem);
        router.push(resposta.destino ?? "/efetivos/revisao");
      } else {
        toast.error(resposta.mensagem);
      }

      return resposta;
    },
    estadoInicialRevisao,
  );

  if (!confirmando) {
    return (
      <Button type="button" variant="ghost" onClick={() => setConfirmando(true)}>
        <Trash2 aria-hidden />
        Descartar relatorio
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-muted-foreground text-sm">Descartar sem lancar nada?</span>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        disabled={pendente}
        onClick={() => {
          const dados = new FormData();
          dados.set("relatorioId", relatorioId);
          startTransition(() => despachar(dados));
        }}
      >
        {pendente ? <LoaderCircle className="animate-spin" /> : <Trash2 aria-hidden />}
        Descartar
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmando(false)}>
        Cancelar
      </Button>
    </div>
  );
}
