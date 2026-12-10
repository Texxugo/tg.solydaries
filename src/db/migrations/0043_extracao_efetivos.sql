CREATE TYPE "public"."efetivo_extraido_confianca" AS ENUM('alta', 'media', 'baixa');--> statement-breakpoint
CREATE TYPE "public"."efetivo_extraido_excecao" AS ENUM('cobertura', 'ft', 'troca', 'sem_cobertura');--> statement-breakpoint
CREATE TYPE "public"."extracao_efetivo_status" AS ENUM('em_andamento', 'concluida', 'erro');--> statement-breakpoint
CREATE TYPE "public"."relatorio_efetivo_periodo" AS ENUM('diurno', 'noturno');--> statement-breakpoint
CREATE TYPE "public"."relatorio_efetivo_status" AS ENUM('a_confirmar', 'confirmado', 'descartado', 'substituido');--> statement-breakpoint
CREATE TABLE "efetivos_extraidos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"relatorio_id" uuid NOT NULL,
	"ordem" integer NOT NULL,
	"local_texto" text,
	"local_id" uuid,
	"vaga" text,
	"funcionario_texto" text NOT NULL,
	"funcionario_id" uuid,
	"freelancer_id" uuid,
	"possivel_freelancer" boolean DEFAULT false NOT NULL,
	"hora_entrada" time,
	"hora_saida" time,
	"escala" text,
	"excecao" "efetivo_extraido_excecao",
	"excecao_tipo_id" uuid,
	"excecao_cobrindo" text,
	"excecao_texto_original" text,
	"confianca" "efetivo_extraido_confianca" NOT NULL,
	CONSTRAINT "efetivos_extraidos_uma_pessoa" CHECK ("efetivos_extraidos"."funcionario_id" is null or "efetivos_extraidos"."freelancer_id" is null),
	CONSTRAINT "efetivos_extraidos_detalhe_da_excecao" CHECK ("efetivos_extraidos"."excecao" is not null or ("efetivos_extraidos"."excecao_tipo_id" is null and "efetivos_extraidos"."excecao_cobrindo" is null))
);
--> statement-breakpoint
CREATE TABLE "extracoes_efetivo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"grupo_efetivo_id" uuid NOT NULL,
	"dia" date NOT NULL,
	"status" "extracao_efetivo_status" DEFAULT 'em_andamento' NOT NULL,
	"mensagens" integer NOT NULL,
	"modelo" text NOT NULL,
	"modelo_resposta" text,
	"resposta" jsonb,
	"erro" text,
	"tokens_entrada" integer,
	"tokens_saida" integer,
	"tokens_cache_leitura" integer,
	"tokens_cache_escrita" integer,
	"solicitada_por" uuid,
	"iniciada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"concluida_em" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "relatorios_efetivo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"extracao_id" uuid NOT NULL,
	"mensagem_id" uuid,
	"ordem" integer NOT NULL,
	"posto_texto" text,
	"posto_id" uuid,
	"cidade" text,
	"data" date NOT NULL,
	"data_inferida" boolean DEFAULT false NOT NULL,
	"periodo" "relatorio_efetivo_periodo",
	"lideranca" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"alertas" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" "relatorio_efetivo_status" DEFAULT 'a_confirmar' NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "mensagens_efetivo" ADD COLUMN "extracao_id" uuid;--> statement-breakpoint
ALTER TABLE "efetivos_extraidos" ADD CONSTRAINT "efetivos_extraidos_relatorio_id_relatorios_efetivo_id_fk" FOREIGN KEY ("relatorio_id") REFERENCES "public"."relatorios_efetivo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efetivos_extraidos" ADD CONSTRAINT "efetivos_extraidos_local_id_locais_id_fk" FOREIGN KEY ("local_id") REFERENCES "public"."locais"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efetivos_extraidos" ADD CONSTRAINT "efetivos_extraidos_funcionario_id_funcionarios_id_fk" FOREIGN KEY ("funcionario_id") REFERENCES "public"."funcionarios"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efetivos_extraidos" ADD CONSTRAINT "efetivos_extraidos_freelancer_id_freelancers_id_fk" FOREIGN KEY ("freelancer_id") REFERENCES "public"."freelancers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "efetivos_extraidos" ADD CONSTRAINT "efetivos_extraidos_excecao_tipo_id_efetivo_tipos_id_fk" FOREIGN KEY ("excecao_tipo_id") REFERENCES "public"."efetivo_tipos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extracoes_efetivo" ADD CONSTRAINT "extracoes_efetivo_grupo_efetivo_id_grupos_efetivo_id_fk" FOREIGN KEY ("grupo_efetivo_id") REFERENCES "public"."grupos_efetivo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "extracoes_efetivo" ADD CONSTRAINT "extracoes_efetivo_solicitada_por_usuarios_id_fk" FOREIGN KEY ("solicitada_por") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relatorios_efetivo" ADD CONSTRAINT "relatorios_efetivo_extracao_id_extracoes_efetivo_id_fk" FOREIGN KEY ("extracao_id") REFERENCES "public"."extracoes_efetivo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relatorios_efetivo" ADD CONSTRAINT "relatorios_efetivo_mensagem_id_mensagens_efetivo_id_fk" FOREIGN KEY ("mensagem_id") REFERENCES "public"."mensagens_efetivo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "relatorios_efetivo" ADD CONSTRAINT "relatorios_efetivo_posto_id_postos_id_fk" FOREIGN KEY ("posto_id") REFERENCES "public"."postos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "efetivos_extraidos_relatorio" ON "efetivos_extraidos" USING btree ("relatorio_id");--> statement-breakpoint
CREATE INDEX "extracoes_efetivo_grupo_dia" ON "extracoes_efetivo" USING btree ("grupo_efetivo_id","dia");--> statement-breakpoint
CREATE UNIQUE INDEX "extracoes_efetivo_uma_em_andamento" ON "extracoes_efetivo" USING btree ("grupo_efetivo_id","dia") WHERE "extracoes_efetivo"."status" = 'em_andamento';--> statement-breakpoint
CREATE INDEX "relatorios_efetivo_extracao" ON "relatorios_efetivo" USING btree ("extracao_id");--> statement-breakpoint
CREATE INDEX "relatorios_efetivo_a_confirmar" ON "relatorios_efetivo" USING btree ("data") WHERE "relatorios_efetivo"."status" = 'a_confirmar';--> statement-breakpoint
ALTER TABLE "mensagens_efetivo" ADD CONSTRAINT "mensagens_efetivo_extracao_id_extracoes_efetivo_id_fk" FOREIGN KEY ("extracao_id") REFERENCES "public"."extracoes_efetivo"("id") ON DELETE set null ON UPDATE no action;