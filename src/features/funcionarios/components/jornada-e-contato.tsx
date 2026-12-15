"use client";

import { Check, LoaderCircle } from "lucide-react";
import { startTransition, useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ehDataValida, formatarData } from "@/features/competencias/periodo";
import { CampoEscala } from "@/features/escalas/components/campo-escala";
import { diaDoCiclo, ehDiaTrabalhado } from "@/features/escalas/jornada";
import type { EscalaParaAtribuicao } from "@/features/escalas/types";
import { definirJornada, definirTelefone } from "@/features/funcionarios/actions";
import { formatarTelefone, normalizarTelefone } from "@/features/funcionarios/telefone";
import {
  estadoInicialDefinirJornada,
  estadoInicialDefinirTelefone,
  type FuncionarioResumo,
} from "@/features/funcionarios/types";
import { cn } from "@/lib/utils";

/**
 * O bloco "Jornada e contato" ao lado dos dados da folha: escala, inicio do
 * ciclo, o que isso diz de hoje e o WhatsApp. Sao os campos que nascem no
 * portal — a importacao nunca os toca —, e por isso ficam fora do formulario da
 * folha e gravam a cada alteracao, sem botao.
 *
 * Escala e inicio andam juntos (`check` no banco): escolher a escala sem o
 * inicio destaca o campo do inicio e so grava quando os dois estiverem
 * preenchidos. Tirar a escala tira o inicio junto.
 *
 * No cadastro novo (`funcionario` nulo) os campos tem `name` e vao no envio do
 * formulario da pagina — nao ha a quem gravar antes de a pessoa existir.
 */
export function JornadaEContato({
  funcionario,
  escalas,
  hoje,
  erros,
}: {
  funcionario: FuncionarioResumo | null;
  escalas: readonly EscalaParaAtribuicao[];
  hoje: string;
  /** So no cadastro novo: os erros que a action de criar devolveu. */
  erros?: Partial<Record<"escalaId" | "inicioCiclo" | "telefone", string[]>>;
}) {
  const novo = funcionario === null;
  const [escalaId, setEscalaId] = useState(funcionario?.escala?.escalaId ?? "");
  const [inicio, setInicio] = useState(funcionario?.escala?.inicioCiclo ?? "");
  const [telefone, setTelefone] = useState(
    funcionario?.telefone ? formatarTelefone(funcionario.telefone) : "",
  );
  const [salvo, setSalvo] = useState<string | null>(null);

  const [jornada, gravarJornada, gravandoJornada] = useActionState(
    definirJornada,
    estadoInicialDefinirJornada,
  );
  const [contato, gravarContato, gravandoContato] = useActionState(
    definirTelefone,
    estadoInicialDefinirTelefone,
  );

  // A confirmacao fica ao lado do titulo; a recusa vira aviso no canto.
  const [vistos, setVistos] = useState({ jornada, contato });

  if (vistos.jornada !== jornada || vistos.contato !== contato) {
    const mudou = vistos.jornada !== jornada ? jornada : contato;
    setVistos({ jornada, contato });
    setSalvo(mudou.status === "success" ? (mudou.mensagem ?? null) : null);
  }

  useEffect(() => {
    for (const estado of [jornada, contato]) {
      if (estado.status === "error" && !estado.erros) {
        toast.error(estado.mensagem);
      }
    }
  }, [jornada, contato]);

  function salvarJornada(proximaEscala: string, proximoInicio: string) {
    if (novo) {
      return;
    }

    // Os dois ou nenhum: com so a escala, espera o inicio.
    if (proximaEscala && !ehDataValida(proximoInicio)) {
      return;
    }

    const dados = new FormData();
    dados.set("funcionarioId", funcionario.id);
    dados.set("escalaId", proximaEscala);
    dados.set("inicioCiclo", proximaEscala ? proximoInicio : "");
    startTransition(() => gravarJornada(dados));
  }

  function salvarTelefone() {
    // Compara os digitos: "(62) 9..." digitado e "55629..." gravado sao o mesmo numero.
    const digitos = telefone.trim() ? normalizarTelefone(telefone) : "";

    if (novo || digitos === (funcionario.telefone ?? "")) {
      return;
    }

    const dados = new FormData();
    dados.set("funcionarioId", funcionario.id);
    dados.set("telefone", telefone);
    startTransition(() => gravarContato(dados));
  }

  const escala = escalas.find((atual) => atual.id === escalaId) ?? null;
  const faltaInicio = escalaId !== "" && !ehDataValida(inicio);
  const erroEscala = (novo ? erros?.escalaId : jornada.erros?.escalaId)?.[0];
  const erroInicio = (novo ? erros?.inicioCiclo : jornada.erros?.inicioCiclo)?.[0];
  const erroTelefone = (novo ? erros?.telefone : contato.erros?.telefone)?.[0];
  const gravando = gravandoJornada || gravandoContato;

  return (
    <aside className="bg-muted/40 sticky top-6 flex w-72 shrink-0 flex-col gap-4 rounded-lg border p-4 shadow-xs">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">Jornada e contato</h2>
        {gravando ? (
          <span className="text-muted-foreground flex items-center gap-1 text-xs">
            <LoaderCircle className="size-3 animate-spin" aria-hidden />
            Salvando
          </span>
        ) : salvo ? (
          <span className="text-ok flex items-center gap-1 text-xs" role="status">
            <Check className="size-3" aria-hidden />
            {salvo}
          </span>
        ) : null}
      </div>

      <CampoEscala
        escalas={escalas}
        id="escalaId"
        name={novo ? "escalaId" : "escala-da-ficha"}
        defaultValue={escalaId}
        rotuloVazio="Sem escala"
        erro={erroEscala}
        aoMudar={(proxima) => {
          setEscalaId(proxima);

          if (!proxima) {
            setInicio("");
          }

          salvarJornada(proxima, proxima ? inicio : "");
        }}
      />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="inicioCiclo">Início do ciclo</Label>
        <Input
          id="inicioCiclo"
          name={novo ? "inicioCiclo" : undefined}
          type="date"
          value={inicio}
          onChange={(evento) => {
            setInicio(evento.target.value);

            if (ehDataValida(evento.target.value)) {
              salvarJornada(escalaId, evento.target.value);
            }
          }}
          aria-invalid={Boolean(erroInicio) || faltaInicio}
          className={cn(faltaInicio && "ring-aviso/30 border-aviso ring-3")}
        />
        {erroInicio ? (
          <p className="text-destructive text-xs">{erroInicio}</p>
        ) : faltaInicio ? (
          <p className="text-aviso text-xs">
            {novo ? "Informe o início do ciclo." : "Informe o início para salvar a escala."}
          </p>
        ) : null}
      </div>

      {escala && ehDataValida(inicio) && inicio <= hoje ? (
        <p className="bg-background rounded-md border px-2.5 py-1.5 text-xs">
          <span className="text-muted-foreground">Hoje, {formatarData(hoje)}: </span>
          <span className="font-medium">
            {ehDiaTrabalhado(hoje, inicio, escala) ? "dia de trabalho" : "folga"}
          </span>
          <span className="text-muted-foreground">
            {" "}
            · dia {diaDoCiclo(hoje, inicio, escala)} de {escala.diasCiclo} do ciclo
          </span>
        </p>
      ) : null}

      <div className="flex flex-col gap-1.5 border-t pt-4">
        <Label htmlFor="telefone">WhatsApp</Label>
        <Input
          id="telefone"
          name={novo ? "telefone" : undefined}
          type="tel"
          inputMode="tel"
          placeholder="(62) 99999-9999"
          value={telefone}
          onChange={(evento) => setTelefone(evento.target.value)}
          onBlur={salvarTelefone}
          onKeyDown={(evento) => {
            if (evento.key === "Enter" && !novo) {
              evento.preventDefault();
              salvarTelefone();
            }
          }}
          aria-invalid={Boolean(erroTelefone)}
        />
        {erroTelefone ? <p className="text-destructive text-xs">{erroTelefone}</p> : null}
      </div>

      <p className="text-muted-foreground text-xs">
        {novo ? "Vai junto ao salvar o cadastro." : "Salva ao alterar."}
      </p>
    </aside>
  );
}
