import {
  ArrowLeftRight,
  CalendarClock,
  CalendarRange,
  CircleAlert,
  ClipboardCheck,
  ClipboardList,
  ClipboardPenLine,
  FileUp,
  FileWarning,
  Inbox,
  KeyRound,
  ListChecks,
  MapPin,
  MessagesSquare,
  Scale,
  Send,
  Table2,
  Tags,
  Timer,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

import type { IdDoItem } from "./itens";

/**
 * Icone de cada item do menu. Fica separado do catalogo porque `itens.ts` e
 * modulo puro — o layout o importa e nao deve arrastar componentes React.
 *
 * O `Record<IdDoItem, ...>` garante que um item novo nao passe sem icone.
 */
export const iconesDoItem: Record<IdDoItem, LucideIcon> = {
  efetivos: UserCheck,
  revisao: Inbox,
  escala: Table2,
  movimentacoes: ArrowLeftRight,
  ocorrencias: FileWarning,
  extras: Timer,
  sinalizados: CircleAlert,
  conferencia: ClipboardCheck,
  pendencias: ListChecks,
  envio: Send,
  "importar-marcacoes": FileUp,
  apontamentos: ClipboardPenLine,
  regras: Scale,
  funcionarios: Users,
  postos: MapPin,
  escalas: CalendarClock,
  eventos: Tags,
  locais: ClipboardList,
  grupos: MessagesSquare,
  competencias: CalendarRange,
  acessos: KeyRound,
};
