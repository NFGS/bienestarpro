-- SEG-06: ninguna encuesta existente puede conservar un umbral menor que k = 5.
UPDATE "surveys" SET "min_responses" = 5 WHERE "min_responses" < 5;
--> statement-breakpoint
ALTER TABLE "surveys" ADD CONSTRAINT "surveys_min_responses_min" CHECK ("surveys"."min_responses" >= 5);