ALTER TABLE "efetivos" ADD COLUMN "relatorio_efetivo_id" uuid;--> statement-breakpoint
ALTER TABLE "efetivos_extraidos" ADD COLUMN "efetivo_id" uuid;--> statement-breakpoint
ALTER TABLE "relatorios_efetivo" ADD COLUMN "revisado_por" uuid;--> statement-breakpoint
ALTER TABLE "relatorios_efetivo" ADD COLUMN "revisado_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "efetivos" ADD CONSTRAINT "efetivos_relatorio_efetivo_id_relatorios_efetivo_id_fk" FOREIGN KEY ("relatorio_efetivo_id") REFERENCES "public"."relatorios_efetivo"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efetivos_extraidos" ADD CONSTRAINT "efetivos_extraidos_efetivo_id_efetivos_id_fk" FOREIGN KEY ("efetivo_id") REFERENCES "public"."efetivos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relatorios_efetivo" ADD CONSTRAINT "relatorios_efetivo_revisado_por_usuarios_id_fk" FOREIGN KEY ("revisado_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "efetivos_relatorio" ON "efetivos" USING btree ("relatorio_efetivo_id") WHERE "efetivos"."relatorio_efetivo_id" is not null;