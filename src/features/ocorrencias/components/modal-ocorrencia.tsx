"use client";

import { FileDown, LoaderCircle, Save, Trash2 } from "lucide-react";
import { startTransition, useActionState, useId, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { formatarData } from "@/features/competencias/periodo";
import { formatarTamanho } from "@/features/movimentacoes/arquivos";
import {
  CampoDocumentos,
  type ItemDaFila,
} from "@/features/movimentacoes/components/campo-documentos";
import { excluirOcorrencia, salvarOcorrencia } from "@/features/ocorrencias/actions";
import {
  MAXIMO_DE_EVIDENCIAS,
  REGRAS_DA_EVIDENCIA,
  TAMANHO_MAXIMO_DA_EVIDENCIA,
} from "@/features/ocorrencias/evidencias-regras";
import {
  ASSUNTO_MAXIMO,
  DESCRICAO_MAXIMA,
  estadoInicialExcluirOcorrencia,
  estadoInicialSalvarOcorrencia,
  hrefDaEvidencia,
  hrefDoDocumento,
  type OcorrenciaResumo,
} from "@/features/ocorrencias/types";
import type { PostoParaEscolha } from "@/features/postos/types";

/**
 * O modal da ocorrencia: registrar uma nova ou abrir uma existente.
 *
 * O conteudo so existe com o modal aberto (o Radix desmonta o `Content` ao
 * fechar), entao cada abertura comeca do zero — nada da ocorrencia anterior
 * vaza para a seguinte.
 */
export function ModalOcorrencia({
  aberto,
  aoFechar,
  ocorrencia,
  postos,
  periodo,
  dataPadrao,
}: {
  aberto: boolean;
  aoFechar: () => void;
  /** `null` registra uma nova. */
  ocorrencia: OcorrenciaResumo | null;
  postos: readonly PostoParaEscolha[];
  periodo: { inicio: string; fim: string };
  dataPadrao: string;
}) {
  return (
    <Dialog open={aberto} onOpenChange={(proximo) => (proximo ? null : aoFechar())}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {ocorrencia ? `Ocorrencia de ${formatarData(ocorrencia.data)}` : "Registrar ocorrencia"}
          </DialogTitle>
          <DialogDescription>
            {ocorrencia
              ? `${ocorrencia.posto.codigo} · registrada${ocorrencia.registradoPor ? ` por ${ocorrencia.registradoPor}` : ""}.`
              : "O memorando em Word e baixado ao registrar."}
          </DialogDescription>
        </DialogHeader>

        <Formulario
          ocorrencia={ocorrencia}
          postos={postos}
          periodo={periodo}
          dataPadrao={dataPadrao}
          aoConcluir={aoFechar}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Baixa o memorando sem sair da tela: um `<a download>` criado e clicado na
 * hora. O arquivo e gerado pela rota a partir do que acabou de ser gravado.
 */
function baixarDocumento(ocorrenciaId: string) {
  const link = document.createElement("a");
  link.href = hrefDoDocumento(ocorrenciaId);
  link.download = "";
  document.body.append(link);
  link.click();
  link.remove();
}

function Formulario({
  ocorrencia,
  postos,
  periodo,
  dataPadrao,
  aoConcluir,
}: {
  ocorrencia: OcorrenciaResumo | null;
  postos: readonly PostoParaEscolha[];
  periodo: { inicio: string; fim: string };
  dataPadrao: string;
  aoConcluir: () => void;
}) {
  const prefixo = useId();

  const [fila, setFila] = useState<ItemDaFila[]>([]);
  const [removidos, setRemovidos] = useState<ReadonlySet<string>>(new Set());

  /*
    O envio chama a action pela mao (`onSubmit` + `startTransition`), e nao por
    `<form action>`, pelo mesmo motivo do modal das movimentacoes: os prints
    reduzidos moram no estado da fila, e nao num `input[type=file]`. De quebra,
    o React nao reseta o formulario, e a recusa deixa o que foi digitado.
  */
  const [estado, despachar, pendente] = useActionState(
    async (anterior: typeof estadoInicialSalvarOcorrencia, dados: FormData) => {
      const resposta = await salvarOcorrencia(anterior, dados);

      if (resposta.status === "success" && resposta.ocorrenciaId) {
        const id = resposta.ocorrenciaId;

        // A ocorrencia nova ja sai com o memorando; a edicao oferece o arquivo
        // atualizado, sem baixar a cada correcao de digitacao.
        if (ocorrencia) {
          toast.success(resposta.mensagem, {
            action: { label: "Baixar Word", onClick: () => baixarDocumento(id) },
          });
        } else {
          toast.success(`${resposta.mensagem} Baixando o memorando...`);
          baixarDocumento(id);
        }

        aoConcluir();
      } else if (!resposta.erros) {
        toast.error(resposta.mensagem);
      }

      return resposta;
    },
    estadoInicialSalvarOcorrencia,
  );

  const processando = fila.some((item) => item.estado === "processando");
  const erros = estado.status === "error" ? estado.erros : undefined;

  // O posto gravado continua escolhivel mesmo desativado: a action aceita
  // mante-lo, e sem ele o campo apareceria vazio na edicao.
  const opcoes =
    ocorrencia && !postos.some((posto) => posto.id === ocorrencia.posto.id)
      ? [...postos, { ...ocorrencia.posto, nome: `${ocorrencia.posto.nome} (inativo)` }]
      : postos;

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (processando) {
      toast.info("Aguarde a reducao das imagens terminar.");
      return;
    }

    const dados = new FormData(evento.currentTarget);

    for (const item of fila) {
      if (item.estado === "pronto") {
        dados.append("evidencias", item.arquivo, item.arquivo.name);
      }
    }

    startTransition(() => despachar(dados));
  }

  return (
    <>
      <form id={`${prefixo}-form`} onSubmit={enviar} className="space-y-5">
        {ocorrencia ? <input type="hidden" name="ocorrenciaId" value={ocorrencia.id} /> : null}

        {[...removidos].map((id) => (
          <input key={id} type="hidden" name="removerEvidencias" value={id} />
        ))}

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <div className="space-y-2">
            <Label htmlFor={`${prefixo}-posto`}>Posto</Label>
            <NativeSelect
              id={`${prefixo}-posto`}
              name="postoId"
              required
              defaultValue={ocorrencia?.posto.id ?? ""}
              aria-invalid={Boolean(erros?.postoId)}
            >
              <option value="" disabled>
                Escolha o posto
              </option>
              {opcoes.map((posto) => (
                <option key={posto.id} value={posto.id}>
                  {posto.codigo} · {posto.nome}
                </option>
              ))}
            </NativeSelect>
            <Erro mensagens={erros?.postoId} />
          </div>

          <div className="space-y-2">
            <Label htmlFor={`${prefixo}-data`}>Data</Label>
            {/* `min`/`max` sao a competencia; quem posta outra data esbarra na action. */}
            <Input
              id={`${prefixo}-data`}
              name="data"
              type="date"
              required
              min={periodo.inicio}
              max={periodo.fim}
              defaultValue={ocorrencia?.data ?? dataPadrao}
              aria-invalid={Boolean(erros?.data)}
            />
            <Erro mensagens={erros?.data} />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${prefixo}-assunto`}>Assunto</Label>
          <Input
            id={`${prefixo}-assunto`}
            name="assunto"
            required
            maxLength={ASSUNTO_MAXIMO}
            placeholder="Ex.: Alteracao de escala"
            defaultValue={ocorrencia?.assunto}
            aria-invalid={Boolean(erros?.assunto)}
          />
          <Erro mensagens={erros?.assunto} />
        </div>

        <div className="space-y-2">
          <Label htmlFor={`${prefixo}-descricao`}>O que aconteceu</Label>
          <Textarea
            id={`${prefixo}-descricao`}
            name="descricao"
            required
            rows={6}
            maxLength={DESCRICAO_MAXIMA}
            defaultValue={ocorrencia?.descricao}
            aria-invalid={Boolean(erros?.descricao)}
          />
          <Erro mensagens={erros?.descricao} />
        </div>

        <div className="space-y-2">
          {/* Texto, e nao `<Label>`: o alvo e uma area de soltar, e nao um campo. */}
          <p className="text-sm leading-none font-medium">
            Evidencias <span className="text-muted-foreground font-normal">(opcional)</span>
          </p>
          <CampoDocumentos
            fila={fila}
            setFila={setFila}
            gravados={ocorrencia?.evidencias ?? []}
            removidos={removidos}
            alternarRemocao={(id) =>
              setRemovidos((atual) => {
                const proximo = new Set(atual);

                if (!proximo.delete(id)) {
                  proximo.add(id);
                }

                return proximo;
              })
            }
            erro={erros?.evidencias?.[0]}
            regras={REGRAS_DA_EVIDENCIA}
            maximo={MAXIMO_DE_EVIDENCIAS}
            textos={{
              alvo: "Arraste os prints aqui",
              ajuda: `Imagens · ate ${MAXIMO_DE_EVIDENCIAS} · reduzidas automaticamente para ate ${formatarTamanho(TAMANHO_MAXIMO_DA_EVIDENCIA)} · entram no memorando na ordem em que forem anexadas`,
              limite: `Limite de ${MAXIMO_DE_EVIDENCIAS} evidencias por ocorrencia.`,
            }}
            hrefDoGravado={hrefDaEvidencia}
          />
        </div>
      </form>

      <DialogFooter className="justify-between">
        {ocorrencia ? <Excluir ocorrencia={ocorrencia} aoConcluir={aoConcluir} /> : <span />}

        <div className="flex flex-wrap items-center gap-2">
          {/* O arquivo e do que esta gravado: o que foi mudado aqui so entra depois de salvar. */}
          {ocorrencia ? (
            <Button asChild variant="outline">
              <a href={hrefDoDocumento(ocorrencia.id)} download>
                <FileDown aria-hidden />
                Baixar Word
              </a>
            </Button>
          ) : null}

          <Button type="submit" form={`${prefixo}-form`} disabled={pendente || processando}>
            {pendente ? <LoaderCircle className="animate-spin" /> : <Save aria-hidden />}
            {pendente
              ? "Salvando..."
              : processando
                ? "Reduzindo imagens..."
                : ocorrencia
                  ? "Salvar"
                  : "Registrar e gerar Word"}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

/**
 * Excluir pede um segundo clique: e o unico gesto do modal sem desfazer, e leva
 * junto as evidencias. Form proprio, fora do da ocorrencia — `<form>` dentro de
 * `<form>` nao existe em HTML.
 */
function Excluir({
  ocorrencia,
  aoConcluir,
}: {
  ocorrencia: OcorrenciaResumo;
  aoConcluir: () => void;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [, despachar, pendente] = useActionState(
    async (anterior: typeof estadoInicialExcluirOcorrencia, dados: FormData) => {
      const resposta = await excluirOcorrencia(anterior, dados);

      if (resposta.status === "success") {
        toast.success(resposta.mensagem);
        aoConcluir();
      } else {
        toast.error(resposta.mensagem);
      }

      return resposta;
    },
    estadoInicialExcluirOcorrencia,
  );

  if (!confirmando) {
    return (
      <Button type="button" variant="ghost" onClick={() => setConfirmando(true)}>
        <Trash2 aria-hidden />
        Excluir
      </Button>
    );
  }

  return (
    <form action={despachar} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="ocorrenciaId" value={ocorrencia.id} />
      <span className="text-muted-foreground text-sm">
        Excluir com {ocorrencia.evidencias.length} evidencia(s)?
      </span>
      <Button type="submit" variant="destructive" size="sm" disabled={pendente}>
        {pendente ? <LoaderCircle className="animate-spin" /> : <Trash2 aria-hidden />}
        Confirmar
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmando(false)}>
        Cancelar
      </Button>
    </form>
  );
}

function Erro({ mensagens }: { mensagens?: string[] }) {
  return mensagens?.[0] ? <p className="text-destructive text-sm">{mensagens[0]}</p> : null;
}
