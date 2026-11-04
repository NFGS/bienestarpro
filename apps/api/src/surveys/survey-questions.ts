import { asc, eq, inArray } from 'drizzle-orm';
import type { Database } from '../db/db.module';
import { surveyOptions, surveyQuestions } from '../db/schema';
import type { SurveyQuestionDto } from './dto/surveys.dto';

/** Persistencia de la estructura congelable de una encuesta (M7). */
export async function optionsForSurvey(db: Database, surveyId: string) {
  const ids = await db
    .select({ id: surveyQuestions.id })
    .from(surveyQuestions)
    .where(eq(surveyQuestions.surveyId, surveyId));
  if (ids.length === 0) return [];
  return db
    .select()
    .from(surveyOptions)
    .where(inArray(surveyOptions.questionId, ids.map((question) => question.id)))
    .orderBy(asc(surveyOptions.position));
}

export async function insertSurveyQuestions(
  db: Database,
  centerId: string,
  surveyId: string,
  questions: SurveyQuestionDto[],
): Promise<void> {
  for (const [position, question] of questions.entries()) {
    const [row] = await db
      .insert(surveyQuestions)
      .values({
        centerId,
        surveyId,
        position,
        text: question.text,
        type: question.type,
        required: question.required ?? true,
        scaleMin: question.type === 'escala' ? (question.scaleMin ?? 1) : null,
        scaleMax: question.type === 'escala' ? (question.scaleMax ?? 5) : null,
      })
      .returning();
    if (question.type !== 'escala' && (question.options?.length ?? 0) > 0) {
      await db.insert(surveyOptions).values(
        question.options!.map((option, index) => ({
          centerId,
          questionId: row.id,
          position: index,
          label: option.label,
        })),
      );
    }
  }
}
