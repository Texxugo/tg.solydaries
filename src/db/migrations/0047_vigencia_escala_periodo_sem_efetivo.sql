ALTER TABLE "preenchimento_linhas" DROP CONSTRAINT "preenchimento_linhas_uma_pessoa";--> statement-breakpoint
ALTER TABLE "funcao_ciclos" ALTER COLUMN "dias_ciclo" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "funcao_ciclos" ALTER COLUMN "entrada" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "funcao_ciclos" ALTER COLUMN "saida" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "funcao_ciclos" ADD COLUMN "escala_id" uuid;--> statement-breakpoint
ALTER TABLE "preenchimento_linhas" ADD COLUMN "inicio" date;--> statement-breakpoint
ALTER TABLE "preenchimento_linhas" ADD COLUMN "fim" date;--> statement-breakpoint
ALTER TABLE "funcao_ciclos" ADD CONSTRAINT "funcao_ciclos_escala_id_escalas_id_fk" FOREIGN KEY ("escala_id") REFERENCES "public"."escalas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "funcao_ciclos_escala_idx" ON "funcao_ciclos" USING btree ("escala_id");--> statement-breakpoint
ALTER TABLE "preenchimento_linhas" ADD CONSTRAINT "preenchimento_linhas_periodo_valido" CHECK (inicio is null or fim is null or inicio <= fim);--> statement-breakpoint
ALTER TABLE "preenchimento_linhas" ADD CONSTRAINT "preenchimento_linhas_uma_pessoa" CHECK (funcionario_id is null or freelancer_id is null);--> statement-breakpoint
-- Os funcionarios e freelancers fantasma "Sem efetivo" viram a vaga sem efetivo:
-- a linha da grade fica sem dono, com as celulas que ja tinha. O cadastro
-- fantasma e desativado, para nao voltar a ser escolhido como pessoa.
UPDATE "preenchimento_linhas" SET "funcionario_id" = NULL, "freelancer_id" = NULL
WHERE "funcionario_id" IN (SELECT "id" FROM "funcionarios" WHERE "nome" ~* '^\s*sem[\s_-]*efetivo')
   OR "freelancer_id" IN (SELECT "id" FROM "freelancers" WHERE "nome" ~* '^\s*sem[\s_-]*efetivo');--> statement-breakpoint
UPDATE "funcionarios" SET "ativo" = false WHERE "nome" ~* '^\s*sem[\s_-]*efetivo';--> statement-breakpoint
UPDATE "freelancers" SET "ativo" = false WHERE "nome" ~* '^\s*sem[\s_-]*efetivo';
