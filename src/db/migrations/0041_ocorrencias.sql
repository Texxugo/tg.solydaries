ALTER TYPE "public"."area_portal" ADD VALUE 'ocorrencias';--> statement-breakpoint
CREATE TABLE "ocorrencia_evidencias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ocorrencia_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"tipo_mime" text NOT NULL,
	"largura" integer NOT NULL,
	"altura" integer NOT NULL,
	"tamanho" integer NOT NULL,
	"ordem" smallint NOT NULL,
	"conteudo" "bytea" NOT NULL,
	"enviado_por_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ocorrencia_evidencias_tipo_valido" CHECK (tipo_mime in ('image/jpeg', 'image/png')),
	CONSTRAINT "ocorrencia_evidencias_tamanho_valido" CHECK (largura > 0 and altura > 0 and tamanho > 0 and tamanho = octet_length(conteudo))
);
--> statement-breakpoint
CREATE TABLE "ocorrencias" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"competencia_id" uuid NOT NULL,
	"posto_id" uuid NOT NULL,
	"data" date NOT NULL,
	"assunto" text NOT NULL,
	"descricao" text NOT NULL,
	"registrado_por_id" uuid,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ocorrencias_assunto_preenchido" CHECK (length(btrim(assunto)) > 0),
	CONSTRAINT "ocorrencias_descricao_preenchida" CHECK (length(btrim(descricao)) > 0)
);
--> statement-breakpoint
ALTER TABLE "ocorrencia_evidencias" ADD CONSTRAINT "ocorrencia_evidencias_ocorrencia_id_ocorrencias_id_fk" FOREIGN KEY ("ocorrencia_id") REFERENCES "public"."ocorrencias"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ocorrencia_evidencias" ADD CONSTRAINT "ocorrencia_evidencias_enviado_por_id_usuarios_id_fk" FOREIGN KEY ("enviado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ocorrencias" ADD CONSTRAINT "ocorrencias_competencia_id_competencias_id_fk" FOREIGN KEY ("competencia_id") REFERENCES "public"."competencias"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ocorrencias" ADD CONSTRAINT "ocorrencias_posto_id_postos_id_fk" FOREIGN KEY ("posto_id") REFERENCES "public"."postos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ocorrencias" ADD CONSTRAINT "ocorrencias_registrado_por_id_usuarios_id_fk" FOREIGN KEY ("registrado_por_id") REFERENCES "public"."usuarios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ocorrencia_evidencias_ocorrencia_idx" ON "ocorrencia_evidencias" USING btree ("ocorrencia_id","ordem");--> statement-breakpoint
CREATE INDEX "ocorrencias_competencia_idx" ON "ocorrencias" USING btree ("competencia_id","data");--> statement-breakpoint
CREATE INDEX "ocorrencias_posto_idx" ON "ocorrencias" USING btree ("posto_id");