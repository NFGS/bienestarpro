CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE "ai_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"center_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"content" text NOT NULL,
	"tokens" integer DEFAULT 0 NOT NULL,
	"embedding" vector(1024) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"center_id" uuid NOT NULL,
	"title" text NOT NULL,
	"source_name" text,
	"source_type" text DEFAULT 'txt' NOT NULL,
	"checksum" text NOT NULL,
	"size_bytes" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_chunks" ADD CONSTRAINT "ai_chunks_center_id_centers_id_fk" FOREIGN KEY ("center_id") REFERENCES "public"."centers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_chunks" ADD CONSTRAINT "ai_chunks_document_id_ai_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."ai_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_documents" ADD CONSTRAINT "ai_documents_center_id_centers_id_fk" FOREIGN KEY ("center_id") REFERENCES "public"."centers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_documents" ADD CONSTRAINT "ai_documents_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_chunks_document_position_unique" ON "ai_chunks" USING btree ("document_id","position");--> statement-breakpoint
CREATE INDEX "ai_chunks_center_idx" ON "ai_chunks" USING btree ("center_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ai_documents_center_checksum_unique" ON "ai_documents" USING btree ("center_id","checksum");
--> statement-breakpoint
ALTER TABLE "ai_chunks" ADD COLUMN "search" tsvector GENERATED ALWAYS AS (to_tsvector('spanish', "content")) STORED;
--> statement-breakpoint
CREATE INDEX "ai_chunks_search_idx" ON "ai_chunks" USING gin ("search");
--> statement-breakpoint
CREATE INDEX "ai_chunks_embedding_hnsw" ON "ai_chunks" USING hnsw ("embedding" vector_cosine_ops);
--> statement-breakpoint
ALTER TABLE "ai_documents" ADD CONSTRAINT "ai_documents_source_type_valid" CHECK ("source_type" in ('txt', 'md', 'html', 'pdf', 'docx'));
--> statement-breakpoint
ALTER TABLE "ai_documents" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_documents" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "ai_documents_tenant_isolation" ON "ai_documents";
--> statement-breakpoint
CREATE POLICY "ai_documents_tenant_isolation" ON "ai_documents"
  USING (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid)
  WITH CHECK (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid);
--> statement-breakpoint
ALTER TABLE "ai_chunks" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_chunks" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS "ai_chunks_tenant_isolation" ON "ai_chunks";
--> statement-breakpoint
CREATE POLICY "ai_chunks_tenant_isolation" ON "ai_chunks"
  USING (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid)
  WITH CHECK (center_id = NULLIF(current_setting('app.centro_id', true), '')::uuid);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "ai_documents", "ai_chunks" TO bienestarpro_app;
