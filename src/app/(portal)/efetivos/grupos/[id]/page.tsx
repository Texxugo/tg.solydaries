import type { Metadata } from "next";
import { ArrowLeft, MessageSquareText, Sparkles } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { exigirAcesso } from "@/features/auth/queries";
import { hojeNoPortal } from "@/features/competencias/periodo";
import { MensagensDoGrupo } from "@/features/efetivos/coleta/components/mensagens-do-grupo";
import { listarMensagensDoGrupo, obterGrupoMonitorado } from "@/features/efetivos/coleta/queries";
import { filtrosMensagensSchema } from "@/features/efetivos/coleta/schema";
import { ROTA_GRUPOS_EFETIVO } from "@/features/efetivos/coleta/types";
import { ExtracoesDoGrupo } from "@/features/efetivos/extracao/components/extracoes-do-grupo";
import { ExtrairAgora } from "@/features/efetivos/extracao/components/extrair-agora";
import { extracaoLigada } from "@/features/efetivos/extracao/extrair";
import { listarExtracoesDoGrupo } from "@/features/efetivos/extracao/queries";
import { AREA_EFETIVOS } from "@/features/efetivos/types";

export const metadata: Metadata = {
  title: "Mensagens do grupo",
  description: "As mensagens coletadas de um grupo do WhatsApp, como chegaram.",
};

export default async function MensagensDoGrupoPage({
  params,
  searchParams,
}: PageProps<"/efetivos/grupos/[id]">) {
  await exigirAcesso(AREA_EFETIVOS);

  const id = z.uuid().safeParse((await params).id);

  if (!id.success) {
    notFound();
  }

  const grupo = await obterGrupoMonitorado(id.data);

  if (!grupo) {
    notFound();
  }

  // Dia, status e pagina sao entrada do usuario: passam pelo Zod antes de virar
  // consulta.
  const filtros = filtrosMensagensSchema.parse(await searchParams);
  const [pagina, extracoes] = await Promise.all([
    listarMensagensDoGrupo(grupo.id, filtros),
    listarExtracoesDoGrupo(grupo.id),
  ]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-6 py-10">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={ROTA_GRUPOS_EFETIVO}>
            <ArrowLeft aria-hidden />
            Voltar para os grupos
          </Link>
        </Button>
      </div>

      <header className="space-y-1">
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">
          {grupo.nome}
          {grupo.posto ? <Badge variant="secondary">{grupo.posto.codigo}</Badge> : null}
          {grupo.ativo ? null : <Badge variant="ghost">Desativado</Badge>}
        </h1>
        <p className="text-muted-foreground font-mono text-xs">{grupo.grupoId}</p>
      </header>

      {/*
        `forceMount` nas duas, como nas outras telas com abas: o dia digitado no
        "Extrair agora" nao se perde por dar uma olhada nas mensagens.
      */}
      <Tabs defaultValue="mensagens">
        <TabsList>
          <TabsTrigger value="mensagens">
            <MessageSquareText aria-hidden />
            Mensagens
            <Badge variant="secondary">{pagina.total}</Badge>
          </TabsTrigger>
          <TabsTrigger value="extracoes">
            <Sparkles aria-hidden />
            Extracoes
          </TabsTrigger>
        </TabsList>

        <TabsContent value="mensagens" forceMount className="pt-2">
          <MensagensDoGrupo grupoId={grupo.id} filtros={filtros} pagina={pagina} />
        </TabsContent>

        <TabsContent value="extracoes" forceMount className="space-y-4 pt-2">
          <ExtrairAgora
            grupoId={grupo.id}
            dia={filtros.data ?? hojeNoPortal()}
            ligada={extracaoLigada()}
          />
          <ExtracoesDoGrupo extracoes={extracoes} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
