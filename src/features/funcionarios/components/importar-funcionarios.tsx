"use client";

import { FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { importarFuncionarios } from "@/features/funcionarios/actions";
import {
  estadoInicialImportacao,
  ROTA_FUNCIONARIOS,
  type ItemDaPrevia,
  type PreviaDaImportacao,
} from "@/features/funcionarios/types";
import { nomeParaExibir } from "@/lib/nome";
import { cn } from "@/lib/utils";

/**
 * A importacao do relatorio da folha, num modal sobre a lista: arquivo, previa
 * e resultado. Cada abertura comeca do zero — o conteudo remonta (`key`), e
 * com ele o estado da action.
 */
export function ImportarFuncionarios({
  aberto,
  aoMudar,
}: {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
}) {
  const [abertura, setAbertura] = useState(0);
  const [ocupado, setOcupado] = useState(false);

  return (
    <Dialog
      open={aberto}
      onOpenChange={(proximo) => {
        // Gravando, o modal fica: fechar no meio nao desfaz a gravacao e so
        // esconderia o resultado.
        if (ocupado) {
          return;
        }

        if (!proximo) {
          setAbertura((atual) => atual + 1);
        }

        aoMudar(proximo);
      }}
    >
      <DialogContent className="flex max-h-[85vh] flex-col gap-4 sm:max-w-[780px]">
        <Conteudo key={abertura} aoFechar={() => aoMudar(false)} aoOcupar={setOcupado} />
      </DialogContent>
    </Dialog>
  );
}

type Aba = "recusadas" | "criar" | "atualizar" | "inalterados";

function Conteudo({
  aoFechar,
  aoOcupar,
}: {
  aoFechar: () => void;
  aoOcupar: (ocupado: boolean) => void;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [estado, formAction, pendente] = useActionState(
    importarFuncionarios,
    estadoInicialImportacao,
  );
  const [, iniciar] = useTransition();
  const [aba, setAba] = useState<Aba | null>(null);

  // Enquanto a action roda, o modal nao fecha: quem o fecha e o pai.
  useEffect(() => aoOcupar(pendente), [pendente, aoOcupar]);

  /**
   * O envio monta o `FormData` a mao: o arquivo mora no estado, e nao num
   * `input[type=file]` que o React limparia depois da action. A confirmacao
   * reenvia o mesmo arquivo — a action refaz o plano, e o que a tela mostrou
   * nao e evidencia.
   */
  function enviar(escolhido: File, confirmar: boolean) {
    const dados = new FormData();
    dados.set("arquivo", escolhido);

    if (confirmar) {
      dados.set("confirmar", "1");
    }

    iniciar(() => formAction(dados));
  }

  function escolher(escolhido: File | undefined) {
    if (!escolhido) {
      return;
    }

    setArquivo(escolhido);
    setAba(null);
    enviar(escolhido, false);
  }

  const seletor = (
    <input
      ref={campo}
      type="file"
      accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      className="sr-only"
      tabIndex={-1}
      onChange={(evento) => {
        escolher(evento.target.files?.[0]);
        evento.target.value = "";
      }}
    />
  );

  if (estado.status === "success" && estado.resultado) {
    const { resultado } = estado;

    return (
      <>
        <DialogHeader>
          <DialogTitle>Importação concluída</DialogTitle>
          <DialogDescription>
            {resultado.criados} cadastrados, {resultado.atualizados} atualizados e{" "}
            {resultado.inalterados} sem mudança
            {resultado.recusadas.length > 0
              ? `; ${resultado.recusadas.length} ${resultado.recusadas.length === 1 ? "linha ficou" : "linhas ficaram"} de fora`
              : ""}
            .
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={aoFechar}>
            Fechar
          </Button>
          {resultado.criados > 0 ? (
            <Button asChild onClick={aoFechar}>
              <Link href={`${ROTA_FUNCIONARIOS}?escala=sem`}>Definir a escala de quem entrou</Link>
            </Button>
          ) : null}
        </DialogFooter>
      </>
    );
  }

  const previa = estado.status === "previa" ? estado.previa : undefined;
  const conferindo = pendente && !previa;

  if (!previa || !arquivo) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>Importar relatório da folha</DialogTitle>
        </DialogHeader>

        <label
          onDragOver={(evento) => {
            evento.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={(evento) => {
            evento.preventDefault();
            setArrastando(false);
            escolher(evento.dataTransfer.files[0]);
          }}
          className={cn(
            "hover:bg-muted/50 flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed px-6 py-10 text-center",
            arrastando && "border-primary bg-primary/5",
          )}
        >
          {seletor}
          {conferindo ? (
            <LoaderCircle className="text-icone size-5 animate-spin" aria-hidden />
          ) : (
            <Upload className="text-icone size-5" aria-hidden />
          )}
          <span className="font-medium">
            {conferindo
              ? `Conferindo ${arquivo?.name}…`
              : "Arraste o arquivo ou clique para escolher"}
          </span>
          <span className="text-muted-foreground text-xs">
            Relação de Empregados, exportada da folha (.xlsx)
          </span>
        </label>

        {estado.status === "error" && !pendente ? (
          <p role="alert" className="text-destructive text-sm">
            {estado.mensagem}
          </p>
        ) : null}
      </>
    );
  }

  const abaAtual: Aba = aba ?? (previa.recusadas.length > 0 ? "recusadas" : "criar");
  const aGravar = previa.criar + previa.atualizar;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Importar relatório da folha</DialogTitle>
        <div className="text-muted-foreground flex items-center gap-2 text-sm">
          <FileSpreadsheet className="text-icone size-4" aria-hidden />
          <span className="text-foreground truncate">{previa.arquivo}</span>
          <span>
            · {previa.lidas} {previa.lidas === 1 ? "linha lida" : "linhas lidas"}
          </span>
          <Button
            variant="link"
            size="sm"
            className="h-auto px-1"
            onClick={() => campo.current?.click()}
            disabled={pendente}
          >
            Trocar
          </Button>
          {seletor}
        </div>
      </DialogHeader>

      {previa.empresasNovas.length > 0 ? (
        <p className="bg-muted rounded-md px-3 py-2 text-sm">
          {previa.empresasNovas.length === 1
            ? "1 empresa nova"
            : `${previa.empresasNovas.length} empresas novas`}
          : {previa.empresasNovas.map(nomeParaExibir).join(", ")}{" "}
          <span className="text-muted-foreground">— o nome vem cortado em 40 caracteres.</span>
        </p>
      ) : null}

      <div className="flex items-center gap-1 border-b" role="tablist">
        <BotaoDaAba
          aba="recusadas"
          atual={abaAtual}
          aoEscolher={setAba}
          total={previa.recusadas.length}
          perigo
        >
          Recusadas
        </BotaoDaAba>
        <BotaoDaAba aba="criar" atual={abaAtual} aoEscolher={setAba} total={previa.criar}>
          Cadastrar
        </BotaoDaAba>
        <BotaoDaAba aba="atualizar" atual={abaAtual} aoEscolher={setAba} total={previa.atualizar}>
          Atualizar
        </BotaoDaAba>
        <BotaoDaAba
          aba="inalterados"
          atual={abaAtual}
          aoEscolher={setAba}
          total={previa.inalterados}
        >
          Sem mudança
        </BotaoDaAba>
      </div>

      <div className="min-h-48 flex-1 overflow-auto">
        <TabelaDaAba aba={abaAtual} previa={previa} />
      </div>

      {estado.status === "error" ? (
        <p role="alert" className="text-destructive text-sm">
          {estado.mensagem}
        </p>
      ) : null}

      <DialogFooter className="items-center sm:justify-between">
        <span className="text-muted-foreground text-sm">
          {previa.recusadas.length > 0
            ? `${previa.recusadas.length === 1 ? "A recusada fica" : `As ${previa.recusadas.length}${previa.recusasCortadas ? "+" : ""} recusadas ficam`} de fora.`
            : null}
        </span>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={aoFechar} disabled={pendente}>
            Cancelar
          </Button>
          <Button onClick={() => enviar(arquivo, true)} disabled={pendente || aGravar === 0}>
            {pendente ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
            {aGravar === 0 ? "Nada a importar" : `Importar ${aGravar}`}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}

function BotaoDaAba({
  aba,
  atual,
  aoEscolher,
  total,
  perigo,
  children,
}: {
  aba: Aba;
  atual: Aba;
  aoEscolher: (aba: Aba) => void;
  total: number;
  perigo?: boolean;
  children: React.ReactNode;
}) {
  const ativa = aba === atual;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={ativa}
      onClick={() => aoEscolher(aba)}
      className={cn(
        "-mb-px flex h-8 items-center gap-1.5 border-b-2 px-2.5 text-sm",
        ativa
          ? "border-primary text-foreground font-medium"
          : "text-muted-foreground hover:text-foreground border-transparent",
      )}
    >
      {children}
      <span
        className={cn(
          "tabular-nums",
          perigo && total > 0 ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {total}
      </span>
    </button>
  );
}

function TabelaDaAba({ aba, previa }: { aba: Aba; previa: PreviaDaImportacao }) {
  if (aba === "inalterados") {
    return (
      <p className="text-muted-foreground px-1 py-6 text-center text-sm">
        {previa.inalterados === 0
          ? "Ninguém do arquivo está igual ao cadastro."
          : `${previa.inalterados} já ${previa.inalterados === 1 ? "está cadastrado" : "estão cadastrados"} exatamente como no arquivo.`}
      </p>
    );
  }

  if (aba === "recusadas") {
    if (previa.recusadas.length === 0) {
      return (
        <p className="text-muted-foreground px-1 py-6 text-center text-sm">
          Nenhuma linha recusada.
        </p>
      );
    }

    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">Linha</TableHead>
            <TableHead>Funcionário</TableHead>
            <TableHead>Motivo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {previa.recusadas.map((recusada) => (
            <TableRow key={`${recusada.linha}-${recusada.identificacao}`}>
              <TableCell className="text-muted-foreground tabular-nums">{recusada.linha}</TableCell>
              <TableCell className="whitespace-normal">{recusada.identificacao}</TableCell>
              <TableCell className="text-destructive whitespace-normal">
                {recusada.motivo}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    );
  }

  const [itens, total, detalhe] =
    aba === "criar"
      ? [previa.amostraCriar, previa.criar, "Cargo"]
      : [previa.amostraAtualizar, previa.atualizar, "O que muda"];

  return <Amostra itens={itens} total={total} detalhe={detalhe} />;
}

function Amostra({
  itens,
  total,
  detalhe,
}: {
  itens: readonly ItemDaPrevia[];
  total: number;
  detalhe: string;
}) {
  if (total === 0) {
    return (
      <p className="text-muted-foreground px-1 py-6 text-center text-sm">Ninguém nesta aba.</p>
    );
  }

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">Linha</TableHead>
            <TableHead>Nome</TableHead>
            <TableHead>Empresa</TableHead>
            <TableHead>{detalhe}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {itens.map((item) => (
            <TableRow key={item.linha}>
              <TableCell className="text-muted-foreground tabular-nums">{item.linha}</TableCell>
              <TableCell>{nomeParaExibir(item.nome)}</TableCell>
              <TableCell className="text-muted-foreground max-w-52 truncate">
                {nomeParaExibir(item.empresa)}
              </TableCell>
              <TableCell className="whitespace-normal">{item.detalhe}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {total > itens.length ? (
        <p className="text-muted-foreground px-1 pt-2 text-xs">
          Mostrando {itens.length} de {total}.
        </p>
      ) : null}
    </>
  );
}
