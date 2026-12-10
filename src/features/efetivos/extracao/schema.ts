import { z } from "zod";

import { ehDataValida } from "@/features/competencias/periodo";

/** O "Extrair agora" da tela do grupo: qual grupo e qual dia. */
export const extrairAgoraSchema = z.object({
  grupoId: z.uuid(),
  dia: z.string().refine(ehDataValida, "Informe o dia"),
});
