CREATE TABLE "survey_participation" (
	"center_id" uuid NOT NULL,
	"survey_id" uuid NOT NULL,
	"learner_id" uuid NOT NULL,
	CONSTRAINT "survey_participation_survey_id_learner_id_pk" PRIMARY KEY("survey_id","learner_id")
);
--> statement-breakpoint
ALTER TABLE "survey_responses" ALTER COLUMN "submitted_at" SET DATA TYPE date USING "submitted_at"::date;--> statement-breakpoint
ALTER TABLE "survey_responses" ALTER COLUMN "submitted_at" SET DEFAULT now();--> statement-breakpoint
ALTER TABLE "survey_participation" ADD CONSTRAINT "survey_participation_center_id_centers_id_fk" FOREIGN KEY ("center_id") REFERENCES "public"."centers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "survey_participation" ADD CONSTRAINT "survey_participation_survey_id_surveys_id_fk" FOREIGN KEY ("survey_id") REFERENCES "public"."surveys"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "survey_participation" ADD CONSTRAINT "survey_participation_learner_id_learners_id_fk" FOREIGN KEY ("learner_id") REFERENCES "public"."learners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "survey_participation_learner_idx" ON "survey_participation" USING btree ("learner_id");
--> statement-breakpoint
-- SEG-06: la participación queda aislada por centro como el resto de tablas de encuestas.
ALTER TABLE "survey_participation" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "survey_participation" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "survey_participation_tenant_isolation" ON "survey_participation";
--> statement-breakpoint
CREATE POLICY "survey_participation_tenant_isolation" ON "survey_participation"
  USING (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid)
  WITH CHECK (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "survey_participation" TO bienestarpro_app;
