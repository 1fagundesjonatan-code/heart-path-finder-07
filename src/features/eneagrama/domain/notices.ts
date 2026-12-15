import { quizNotices } from "../content";

export type QuizNotice = { key: string; text: string };

/** Afirmações (numeradas a partir de 1) em que aparece o microlembrete do primeiro impulso. */
export const REMINDER_QUESTION_NUMBERS: readonly number[] = [40, 80, 120];

/**
 * Aviso discreto ao exibir a afirmação de índice `index`: marcos de 1/3, 2/3 e a última afirmação,
 * ou o microlembrete a cada ~40. Marcos têm prioridade. Função pura; "mostrar uma vez" fica no componente.
 */
export function noticeForIndex(index: number, total: number): QuizNotice | null {
  if (total < 3 || index < 0 || index >= total) return null;
  if (index === total - 1) return { key: "last", text: quizNotices.last };
  if (index === Math.floor(total / 3)) return { key: "third", text: quizNotices.third };
  if (index === Math.floor((total * 2) / 3)) {
    return { key: "two-thirds", text: quizNotices.twoThirds };
  }
  const number = index + 1;
  if (REMINDER_QUESTION_NUMBERS.includes(number)) {
    return { key: `reminder-${number}`, text: quizNotices.firstImpulse };
  }
  return null;
}

/** Posições (0-1) dos marcos na barra de progresso. */
export function milestoneRatios(): readonly number[] {
  return [1 / 3, 2 / 3, 1];
}
