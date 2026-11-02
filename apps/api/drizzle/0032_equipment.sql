CREATE TABLE "equipment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"center_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'disponible' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "equipment_center_code_unique" UNIQUE("center_id","code")
);
--> statement-breakpoint
CREATE TABLE "equipment_loans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"center_id" uuid NOT NULL,
	"equipment_id" uuid NOT NULL,
	"borrower_name" text NOT NULL,
	"borrower_document" text NOT NULL,
	"borrower_type" text DEFAULT 'aprendiz' NOT NULL,
	"borrower_user_id" uuid,
	"borrower_learner_id" uuid,
	"loaned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"due_at" timestamp with time zone,
	"returned_at" timestamp with time zone,
	"status" text DEFAULT 'activo' NOT NULL,
	"notes" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_center_id_centers_id_fk" FOREIGN KEY ("center_id") REFERENCES "public"."centers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_loans" ADD CONSTRAINT "equipment_loans_center_id_centers_id_fk" FOREIGN KEY ("center_id") REFERENCES "public"."centers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_loans" ADD CONSTRAINT "equipment_loans_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_loans" ADD CONSTRAINT "equipment_loans_borrower_user_id_users_id_fk" FOREIGN KEY ("borrower_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_loans" ADD CONSTRAINT "equipment_loans_borrower_learner_id_learners_id_fk" FOREIGN KEY ("borrower_learner_id") REFERENCES "public"."learners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_loans" ADD CONSTRAINT "equipment_loans_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "equipment_loans_equipment_idx" ON "equipment_loans" USING btree ("equipment_id");--> statement-breakpoint
CREATE INDEX "equipment_loans_center_status_idx" ON "equipment_loans" USING btree ("center_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "equipment_loans_active_unique" ON "equipment_loans" USING btree ("equipment_id") WHERE "equipment_loans"."returned_at" is null;
--> statement-breakpoint
CREATE INDEX "equipment_center_idx" ON "equipment" USING btree ("center_id");
--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_status_valid" CHECK ("status" in ('disponible', 'prestado', 'mantenimiento', 'baja'));
--> statement-breakpoint
ALTER TABLE "equipment_loans" ADD CONSTRAINT "equipment_loans_type_valid" CHECK ("borrower_type" in ('aprendiz', 'instructor', 'funcionario', 'visitante'));
--> statement-breakpoint
ALTER TABLE "equipment_loans" ADD CONSTRAINT "equipment_loans_status_valid" CHECK ("status" in ('activo', 'devuelto'));
--> statement-breakpoint
ALTER TABLE "equipment" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "equipment" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "equipment_tenant_isolation" ON "equipment"
  USING (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid)
  WITH CHECK (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "equipment_loans" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "equipment_loans" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "equipment_loans_tenant_isolation" ON "equipment_loans"
  USING (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid)
  WITH CHECK (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "equipment", "equipment_loans" TO bienestarpro_app;
