CREATE TYPE "public"."mensagem_efetivo_imagem_status" AS ENUM('pendente', 'baixada', 'falhou');--> statement-breakpoint
CREATE TYPE "public"."mensagem_efetivo_status" AS ENUM('pendente', 'em_extracao', 'extraida', 'ignorada', 'erro');--> statement-breakpoint
CREATE TYPE "public"."mensagem_efetivo_tipo" AS ENUM('texto', 'imagem', 'outro');--> statement-breakpoint
CREATE TABLE "grupos_detectados" (
	"grupo_id" text PRIMARY KEY NOT NULL,
	"nome" text,
	"primeira_mensagem_em" timestamp with time zone DEFAULT now() NOT NULL,
	"ultima_mensagem_em" timestamp with time zone DEFAULT now() NOT NULL,
	"mensagens" integer DEFAULT 1 NOT NULL,
	"oculto" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grupos_efetivo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"grupo_id" text NOT NULL,
	"nome" text NOT NULL,
	"posto_id" uuid,
	"ativo" boolean DEFAULT true NOT NULL,
	"observacoes_extracao" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"atualizado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mensagens_efetivo" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"message_id" text NOT NULL,
	"grupo_efetivo_id" uuid NOT NULL,
	"remetente_telefone" text,
	"remetente_nome" text,
	"texto" text,
	"texto_original" text,
	"editada_em" timestamp with time zone,
	"tipo" "mensagem_efetivo_tipo" NOT NULL,
	"imagem_url" text,
	"imagem" "bytea",
	"imagem_mime" text,
	"imagem_tamanho" integer,
	"imagem_status" "mensagem_efetivo_imagem_status",
	"imagem_erro" text,
	"payload" jsonb NOT NULL,
	"enviada_em" timestamp with time zone NOT NULL,
	"recebido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"status" "mensagem_efetivo_status" DEFAULT 'pendente' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "grupos_efetivo" ADD CONSTRAINT "grupos_efetivo_posto_id_postos_id_fk" FOREIGN KEY ("posto_id") REFERENCES "public"."postos"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mensagens_efetivo" ADD CONSTRAINT "mensagens_efetivo_grupo_efetivo_id_grupos_efetivo_id_fk" FOREIGN KEY ("grupo_efetivo_id") REFERENCES "public"."grupos_efetivo"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "grupos_efetivo_grupo_unico" ON "grupos_efetivo" USING btree ("grupo_id");--> statement-breakpoint
CREATE INDEX "grupos_efetivo_posto_idx" ON "grupos_efetivo" USING btree ("posto_id");--> statement-breakpoint
CREATE UNIQUE INDEX "mensagens_efetivo_message_unico" ON "mensagens_efetivo" USING btree ("message_id");--> statement-breakpoint
CREATE INDEX "mensagens_efetivo_grupo_enviada" ON "mensagens_efetivo" USING btree ("grupo_efetivo_id","enviada_em");--> statement-breakpoint
CREATE INDEX "mensagens_efetivo_pendentes" ON "mensagens_efetivo" USING btree ("enviada_em") WHERE "mensagens_efetivo"."status" = 'pendente';