"use client";

import { FileSpreadsheet } from "lucide-react";
import { useState } from "react";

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
import { ehDataValida } from "@/features/competencias/periodo";
import {
  MAXIMO_DIAS_DA_EXPORTACAO,
  diasDoPeriodo,
  hrefDaExportacaoDeEfetivos,
  type PostoDoLancamento,
} from "@/features/efetivos/types";

/**
 * O modal "Exportar XLS…" do "⋯" da barra: escolhe o periodo e o posto e baixa a
 * planilha dos lancamentos.
 *
 * O periodo nasce na data da tela e o posto no posto da tela — quem esta
 * lancando o dia 10 no GP01 e clica em exportar quer, antes de tudo, o dia 10
 * do GP01. A barra remonta o componente (`key`) a cada abertura, e e isso que
 * traz os padroes da tela de agora.
 *
 * O download e um `<a href download>` para o Route Handler, como nas outras
 * exportacoes; o periodo so e conferido aqui para nao mandar ninguem a uma
 * pagina de erro — quem vale e o Zod da rota.
 */
export function ExportarEfetivos({
  data,
  postoId,
  postos,
  aberto,
  aoMudar,
}: {
  data: string;
  postoId: string | null;
  postos: PostoDoLancamento[];
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
}) {
  const [de, setDe] = useState(data);
  const [ate, setAte] = useState(data);
  const [posto, setPosto] = useState(postoId ?? "");

  const datasValidas = ehDataValida(de) && ehDataValida(ate);
  const [inicio, fim] = de <= ate ? [de, ate] : [ate, de];
  const dias = datasValidas ? diasDoPeriodo(inicio, fim) : 0;
  const problema = !datasValidas
    ? "Informe as duas datas."
    : dias > MAXIMO_DIAS_DA_EXPORTACAO
      ? `O período pode ter no máximo ${MAXIMO_DIAS_DA_EXPORTACAO} dias (escolhidos: ${dias}).`
      : null;

  return (
    <Dialog open={aberto} onOpenChange={aoMudar}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Exportar lançamentos</DialogTitle>
          <DialogDescription>
            Uma linha por lançamento: data, posto, nome, local, entrada, saída e as observações da
            exceção.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="exportar-de">De</Label>
            <Input
              id="exportar-de"
              type="date"
              value={de}
              onChange={(evento) => setDe(evento.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exportar-ate">Até</Label>
            <Input
              id="exportar-ate"
              type="date"
              value={ate}
              onChange={(evento) => setAte(evento.target.value)}
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="exportar-posto">Posto</Label>
            <NativeSelect
              id="exportar-posto"
              value={posto}
              onChange={(evento) => setPosto(evento.target.value)}
            >
              <option value="">Todos os postos</option>
              {postos.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.codigo} — {item.nome}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        {problema ? (
          <p className="text-destructive text-sm" role="alert">
            {problema}
          </p>
        ) : null}

        <DialogFooter>
          {problema ? (
            <Button disabled>
              <FileSpreadsheet aria-hidden />
              Baixar planilha
            </Button>
          ) : (
            <Button asChild>
              {/* `<a>`, e nao `Link`: o `Link` tentaria navegar e fazer
                  prefetch de um arquivo. */}
              <a
                href={hrefDaExportacaoDeEfetivos({ de: inicio, ate: fim, postoId: posto || null })}
                download
                onClick={() => aoMudar(false)}
              >
                <FileSpreadsheet aria-hidden />
                Baixar planilha
              </a>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
