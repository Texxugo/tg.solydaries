/**
 * Situacoes da folha, como a legenda do relatorio "Relacao de Empregados" as
 * numera. O codigo e gravado em `funcionarios.situacao` exatamente como veio.
 *
 * Modulo puro (nenhum import): e lido pela DAL, pelas paginas e pelos
 * componentes client — mesma regra de `escalas/jornada.ts` e `acessos/areas.ts`.
 *
 * Guardar o codigo, e nao um booleano ativo/inativo, e o que permite a
 * interpretacao da jornada distinguir os casos que **parecem** iguais no ponto:
 * um dia sem marcacao de quem esta de ferias e um dia previsto e justificado;
 * o mesmo dia de quem esta trabalhando e uma falta a apurar.
 *
 * A numeracao tem buracos (nao ha 23) e salta para 90/91 no fim: e a legenda do
 * proprio relatorio, e reescreve-la para ficar sequencial faria os codigos do
 * portal deixarem de bater com os da folha.
 */

/** Quem esta em atividade: a unica situacao de quem deve bater ponto. */
export const SITUACAO_TRABALHANDO = 1;

/** Fim de contrato. Nao e afastamento: nao ha jornada prevista a apurar. */
export const SITUACAO_DEMITIDO = 8;

const CATALOGO = new Map<number, string>([
  [1, "Trabalhando"],
  [2, "Afastado com direitos integrais"],
  [3, "Acidente de trabalho por período superior a 15 dias"],
  [4, "Serviço militar"],
  [5, "Licença maternidade"],
  [6, "Doença por período superior a 15 dias"],
  [7, "Licença sem vencimento"],
  [8, "Demitido"],
  [9, "Férias"],
  [10, "Novo afastamento pelo mesmo acidente de trabalho"],
  [11, "Antecipação ou prorrogação de licença maternidade"],
  [12, "Novo afastamento pela mesma doença"],
  [13, "Exercício de mandato sindical"],
  [14, "Aposentadoria por invalidez: acidente de trabalho"],
  [15, "Aposentadoria por invalidez: doença profissional"],
  [16, "Aposentadoria por invalidez: exceto acidente e doença profissional"],
  [17, "Acidente de trabalho por período de até 15 dias"],
  [18, "Doença por período de até 15 dias"],
  [19, "Aborto não criminoso"],
  [20, "Licença maternidade por adoção de criança de até 1 ano"],
  [21, "Licença maternidade por adoção de criança de 1 a 4 anos"],
  [22, "Licença maternidade por adoção de criança de 4 a 8 anos"],
  [24, "Outros motivos de afastamento"],
  [90, "Suspensão contratual por ação de rescisão indireta"],
  [91, "Suspensão contratual para inquérito de falta grave"],
]);

export type Situacao = { codigo: number; rotulo: string };

/** Todas as situacoes conhecidas, na ordem do codigo — como o `select` as lista. */
export const SITUACOES: readonly Situacao[] = [...CATALOGO.entries()]
  .map(([codigo, rotulo]) => ({ codigo, rotulo }))
  .sort((a, b) => a.codigo - b.codigo);

/**
 * O rotulo da situacao. Codigo desconhecido nao vira erro nem cai no vazio: a
 * folha pode ganhar um codigo novo antes de este catalogo saber dele, e o
 * numero cru ainda diz mais a quem le do que uma tela em branco.
 */
export function rotuloDaSituacao(codigo: number) {
  return CATALOGO.get(codigo) ?? `Situação ${codigo}`;
}

/** `false` para o codigo que a folha ainda nao usava quando isto foi escrito. */
export function ehSituacaoConhecida(codigo: number) {
  return CATALOGO.has(codigo);
}

/**
 * Se a pessoa esta em atividade. Tudo que nao e "Trabalhando" e ausencia com
 * motivo — inclusive a demissao, que nao e afastamento mas tambem nao preve
 * jornada.
 */
export function estaTrabalhando(codigo: number) {
  return codigo === SITUACAO_TRABALHANDO;
}

/** Afastado: ausencia com motivo, contrato ainda em vigor. */
export function estaAfastado(codigo: number) {
  return codigo !== SITUACAO_TRABALHANDO && codigo !== SITUACAO_DEMITIDO;
}

/**
 * O selo curto da situacao, para a linha da lista e a barra da ficha — so
 * quando ela foge do normal. `null` para "Trabalhando": o selo existe para
 * chamar atencao, e quase todo mundo esta trabalhando.
 *
 * Os codigos previdenciarios (doenca e acidente acima de 15 dias, e as
 * reincidencias) viram "INSS", que e como a operacao os chama; os de ate 15
 * dias viram "Atestado".
 */
export function seloDaSituacao(codigo: number): string | null {
  switch (codigo) {
    case SITUACAO_TRABALHANDO:
      return null;
    case 9:
      return "Férias";
    case 3:
    case 6:
    case 10:
    case 12:
      return "INSS";
    case 17:
    case 18:
      return "Atestado";
    case 5:
    case 11:
    case 20:
    case 21:
    case 22:
      return "Licença";
    case 14:
    case 15:
    case 16:
      return "Aposentado";
    case SITUACAO_DEMITIDO:
      return "Demitido";
    default:
      return "Afastado";
  }
}
