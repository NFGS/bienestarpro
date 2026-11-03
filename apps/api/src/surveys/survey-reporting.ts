import type { surveyAnswers, surveyOptions, surveyQuestions } from '../db/schema';

type SurveyQuestionRow = typeof surveyQuestions.$inferSelect;
type SurveyOptionRow = typeof surveyOptions.$inferSelect;
type SurveyAnswerRow = typeof surveyAnswers.$inferSelect;

/** Agrega respuestas por pregunta (sin identidad de respondientes). */
export function aggregateQuestions(
  questions: SurveyQuestionRow[],
  options: SurveyOptionRow[],
  answers: SurveyAnswerRow[],
) {
  return questions.map((question) => {
    const questionAnswers = answers.filter(
      (answer) => answer.questionId === question.id,
    );
    const respondents = new Set(questionAnswers.map((a) => a.responseId)).size;
    const base = {
      id: question.id,
      text: question.text,
      type: question.type,
      required: question.required,
      respondents,
    };
    if (question.type === 'escala') {
      const values = questionAnswers
        .map((answer) => answer.scaleValue)
        .filter((value): value is number => value !== null);
      const distribution = [
        ...values.reduce((map, value) => {
          map.set(value, (map.get(value) ?? 0) + 1);
          return map;
        }, new Map<number, number>()),
      ]
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => a.value - b.value);
      const average = values.length
        ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100
        : null;
      return {
        ...base,
        scaleMin: question.scaleMin,
        scaleMax: question.scaleMax,
        average,
        distribution,
        options: [],
      };
    }
    const counts = options
      .filter((option) => option.questionId === question.id)
      .sort((a, b) => a.position - b.position)
      .map((option) => {
        const count = questionAnswers.filter(
          (answer) => answer.optionId === option.id,
        ).length;
        return {
          optionId: option.id,
          label: option.label,
          count,
          percentage: respondents
            ? Math.round((count / respondents) * 1000) / 10
            : 0,
        };
      });
    return {
      ...base,
      scaleMin: null,
      scaleMax: null,
      average: null,
      distribution: [],
      options: counts,
    };
  });
}

/**
 * Celda CSV segura (SEG-17): neutraliza las fórmulas de hoja de cálculo (= + - @, tabulación y
 * retorno de carro) con un apóstrofo inicial y entrecomilla los saltos de línea o comillas.
 */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

