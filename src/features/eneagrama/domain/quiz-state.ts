import type { Question } from "@/data/enneagram";
import type { Answers } from "./scoring";

export type Phase = "intro" | "reminder" | "quiz" | "card" | "results";

export type QuizState = {
  phase: Phase;
  index: number;
  answers: Answers;
};

export type QuizAction =
  | { type: "start" }
  | { type: "resume"; answers: Answers; index: number }
  | { type: "begin" }
  | { type: "answer"; value: number }
  | { type: "back" }
  | { type: "forward" }
  | { type: "restart" }
  /** Cartão: "Ver meu resultado sem guardar" (nível C). */
  | { type: "skip_card" }
  /** Cartão: o servidor confirmou a gravação. */
  | { type: "card_saved" }
  /** Resultado: reabre o cartão (faixa "Guardar meu resultado"). */
  | { type: "open_card" }
  /**
   * Capa: retoma o resultado guardado no aparelho. `results` vale para quem já guardou no servidor
   * (sem respostas no aparelho) e para quem escolheu "ver sem guardar"; `card` só para quem ainda
   * não decidiu e precisa das respostas completas.
   */
  | { type: "show_results"; destination: "results"; answers?: Answers }
  | { type: "show_results"; destination: "card"; answers: Answers };

export type QuizReducerOptions = {
  /** Fase 0a ligada: depois da última resposta vem o cartão, antes do resultado. */
  withCard: boolean;
};

export const initialQuizState: QuizState = { phase: "intro", index: 0, answers: {} };

/**
 * Reducer puro do fluxo do teste (capa, lembrete, perguntas, resultado). A resposta é gravada e o avanço acontece na mesma transição,
 * então dois cliques/teclas seguidos nunca sobrescrevem a mesma pergunta: o segundo sempre
 * responde a pergunta seguinte.
 */
export function createQuizReducer(
  items: readonly Question[],
  { withCard }: QuizReducerOptions = { withCard: false },
) {
  const lastIndex = items.length - 1;

  return function quizReducer(state: QuizState, action: QuizAction): QuizState {
    switch (action.type) {
      case "start":
        return { phase: "reminder", index: 0, answers: {} };
      case "resume": {
        const index = Math.min(Math.max(action.index, 0), lastIndex);
        return { phase: "reminder", index, answers: action.answers };
      }
      case "begin":
        return state.phase === "reminder" ? { ...state, phase: "quiz" } : state;
      case "restart":
        return initialQuizState;
      case "answer": {
        const current = items[state.index];
        if (state.phase !== "quiz" || !current) return state;
        if (!Number.isInteger(action.value) || action.value < 1 || action.value > 5) return state;
        const answers = { ...state.answers, [current.id]: action.value };
        return state.index >= lastIndex
          ? { phase: withCard ? "card" : "results", index: state.index, answers }
          : { phase: "quiz", index: state.index + 1, answers };
      }
      case "skip_card":
      case "card_saved":
        return state.phase === "card" ? { ...state, phase: "results" } : state;
      case "open_card":
        return withCard && state.phase === "results" ? { ...state, phase: "card" } : state;
      case "show_results": {
        if (!withCard || state.phase !== "intro") return state;
        const answers = action.answers ?? {};
        const complete = items.every((item) => answers[item.id] !== undefined);
        if (action.destination === "card" && !complete) return state;
        return { phase: action.destination, index: lastIndex, answers };
      }
      case "back":
        return state.phase === "quiz" && state.index > 0
          ? { ...state, index: state.index - 1 }
          : state;
      case "forward": {
        const current = items[state.index];
        const canForward =
          state.phase === "quiz" &&
          current !== undefined &&
          state.answers[current.id] !== undefined &&
          state.index < lastIndex;
        return canForward ? { ...state, index: state.index + 1 } : state;
      }
    }
  };
}
