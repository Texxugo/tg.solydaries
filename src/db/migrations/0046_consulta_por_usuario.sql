-- A consulta deixa de ser da sessao de login e passa a ser do usuario. As
-- consultas abertas na hora da troca sao descartadas: quem estava consultando
-- volta para a competencia aberta e religa o toggle se quiser.
DELETE FROM "consultas_competencia";--> statement-breakpoint
ALTER TABLE "consultas_competencia" DROP CONSTRAINT "consultas_competencia_sessao_id_sessoes_id_fk";--> statement-breakpoint
ALTER TABLE "consultas_competencia" DROP COLUMN "sessao_id";--> statement-breakpoint
ALTER TABLE "consultas_competencia" ADD COLUMN "usuario_id" uuid PRIMARY KEY NOT NULL;--> statement-breakpoint
ALTER TABLE "consultas_competencia" ADD CONSTRAINT "consultas_competencia_usuario_id_usuarios_id_fk" FOREIGN KEY ("usuario_id") REFERENCES "public"."usuarios"("id") ON DELETE cascade ON UPDATE no action;
