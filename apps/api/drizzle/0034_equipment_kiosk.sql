CREATE TABLE "equipment_visits" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"center_id" uuid NOT NULL,
	"equipment_id" uuid NOT NULL,
	"owner_name" text NOT NULL,
	"owner_document" text NOT NULL,
	"owner_type" text DEFAULT 'aprendiz' NOT NULL,
	"entered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"exited_at" timestamp with time zone,
	"entry_client_uuid" uuid NOT NULL,
	"exit_client_uuid" uuid,
	"exit_reason" text,
	"anomaly" boolean DEFAULT false NOT NULL,
	"anomaly_reason" text,
	"registered_by_entry" uuid,
	"registered_by_exit" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "equipment_visits_entry_client_uuid_unique" UNIQUE("entry_client_uuid"),
	CONSTRAINT "equipment_visits_exit_client_uuid_unique" UNIQUE("exit_client_uuid")
);
--> statement-breakpoint
CREATE TABLE "visitors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"center_id" uuid NOT NULL,
	"document" text NOT NULL,
	"name" text NOT NULL,
	"phone" text,
	"consent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "visitors_center_document_unique" UNIQUE("center_id","document")
);
--> statement-breakpoint
ALTER TABLE "equipment" ADD COLUMN "serial" text;--> statement-breakpoint
ALTER TABLE "equipment" ADD COLUMN "owner_name" text;--> statement-breakpoint
ALTER TABLE "equipment" ADD COLUMN "owner_document" text;--> statement-breakpoint
ALTER TABLE "equipment" ADD COLUMN "owner_type" text DEFAULT 'aprendiz' NOT NULL;--> statement-breakpoint
ALTER TABLE "equipment_visits" ADD CONSTRAINT "equipment_visits_center_id_centers_id_fk" FOREIGN KEY ("center_id") REFERENCES "public"."centers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_visits" ADD CONSTRAINT "equipment_visits_equipment_id_equipment_id_fk" FOREIGN KEY ("equipment_id") REFERENCES "public"."equipment"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_visits" ADD CONSTRAINT "equipment_visits_registered_by_entry_users_id_fk" FOREIGN KEY ("registered_by_entry") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "equipment_visits" ADD CONSTRAINT "equipment_visits_registered_by_exit_users_id_fk" FOREIGN KEY ("registered_by_exit") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visitors" ADD CONSTRAINT "visitors_center_id_centers_id_fk" FOREIGN KEY ("center_id") REFERENCES "public"."centers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "equipment_visits_center_idx" ON "equipment_visits" USING btree ("center_id","entered_at");--> statement-breakpoint
CREATE UNIQUE INDEX "equipment_visits_open_unique" ON "equipment_visits" USING btree ("equipment_id") WHERE "equipment_visits"."exited_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "equipment_center_serial_unique" ON "equipment" USING btree ("center_id","serial") WHERE "equipment"."serial" is not null;--> statement-breakpoint
ALTER TABLE "equipment" ADD CONSTRAINT "equipment_owner_type_valid" CHECK ("owner_type" in ('aprendiz', 'instructor', 'funcionario', 'visitante'));
--> statement-breakpoint
ALTER TABLE "equipment_visits" ADD CONSTRAINT "equipment_visits_owner_type_valid" CHECK ("owner_type" in ('aprendiz', 'instructor', 'funcionario', 'visitante'));
--> statement-breakpoint
ALTER TABLE "visitors" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "visitors" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "visitors_tenant_isolation" ON "visitors"
  USING (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid)
  WITH CHECK (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "equipment_visits" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "equipment_visits" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY "equipment_visits_tenant_isolation" ON "equipment_visits"
  USING (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid)
  WITH CHECK (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "visitors", "equipment_visits" TO bienestarpro_app;
