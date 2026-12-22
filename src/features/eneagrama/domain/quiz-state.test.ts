import { describe, expect, test } from "vitest";
import type { Question } from "@/data/enneagram";
import { createQuizReducer, initialQuizState, type QuizState } from "./quiz-state";

const items: Question[] = [1, 2, 3].map((id) => ({
  id,
  type: id,
  dimension: "C",
  text: `q${id}`,
  order: id,
}));
const reduce = createQuizReducer(items);

describe("quizReducer", () => {
  const started = reduce(reduce(initialQuizState, { type: "start" }), { type: "begin" });

  test("começar passa pelo lembrete antes das perguntas", () => {
    const reminder = reduce(initialQuizState, { type: "start" });
    expect(reminder).toEqual({ phase: "reminder", index: 0, answers: {} });
    expect(reduce(reminder, { type: "answer", value: 3 })).toBe(reminder);
    expect(reduce(reminder, { type: "begin" })).toEqual({ phase: "quiz", index: 0, answers: {} });
  });

  test("continuar leva ao lembrete mantendo respostas e índice salvos", () => {
    const resumed = reduce(initialQuizState, { type: "resume", answers: { 1: 4, 2: 2 }, index: 2 });
    expect(resumed).toEqual({ phase: "reminder", index: 2, answers: { 1: 4, 2: 2 } });
    const quiz = reduce(resumed, { type: "begin" });
    expect(quiz.phase).toBe("quiz");
    expect(reduce(quiz, { type: "answer", value: 5 }).answers).toEqual({ 1: 4, 2: 2, 3: 5 });
  });

  test("continuar com índice fora do intervalo é ajustado", () => {
    expect(reduce(initialQuizState, { type: "resume", answers: { 1: 1 }, index: 99 }).index).toBe(
      2,
    );
    expect(reduce(initialQuizState, { type: "resume", answers: { 1: 1 }, index: -3 }).index).toBe(
      0,
    );
  });

  test("begin fora do lembrete não faz nada", () => {
    expect(reduce(started, { type: "begin" })).toBe(started);
    expect(reduce(initialQuizState, { type: "begin" })).toBe(initialQuizState);
  });

  test("duas respostas seguidas gravam em perguntas diferentes, sem sobrescrever", () => {
    const first = reduce(started, { type: "answer", value: 4 });
    const second = reduce(first, { type: "answer", value: 2 });
    expect(second.answers).toEqual({ 1: 4, 2: 2 });
    expect(second.index).toBe(2);
  });

  test("responder a última pergunta leva ao resultado", () => {
    const last: QuizState = { ...started, index: 2 };
    const done = reduce(last, { type: "answer", value: 5 });
    expect(done.phase).toBe("results");
    expect(done.answers[3]).toBe(5);
  });

  test("resposta extra depois do resultado é ignorada", () => {
    const done = reduce({ ...started, index: 2 }, { type: "answer", value: 5 });
    expect(reduce(done, { type: "answer", value: 1 })).toBe(done);
  });

  test("rejeita valores fora de 1-5", () => {
    expect(reduce(started, { type: "answer", value: 6 })).toBe(started);
    expect(reduce(started, { type: "answer", value: 0 })).toBe(started);
    expect(reduce(started, { type: "answer", value: 2.5 })).toBe(started);
  });

  test("voltar e refazer a resposta mantém as demais", () => {
    const s = reduce(reduce(started, { type: "answer", value: 4 }), { type: "back" });
    const redone = reduce(s, { type: "answer", value: 1 });
    expect(redone.answers).toEqual({ 1: 1 });
    expect(redone.index).toBe(1);
  });

  test("avançar só é possível com a pergunta atual respondida", () => {
    expect(reduce(started, { type: "forward" })).toBe(started);
    const back = reduce(reduce(started, { type: "answer", value: 3 }), { type: "back" });
    expect(reduce(back, { type: "forward" }).index).toBe(1);
  });

  test("voltar na primeira pergunta não faz nada", () => {
    expect(reduce(started, { type: "back" })).toBe(started);
  });

  test("restart volta à introdução e limpa respostas", () => {
    const s = reduce(started, { type: "answer", value: 3 });
    expect(reduce(s, { type: "restart" })).toEqual(initialQuizState);
  });
});

describe("quizReducer com o cartão (fase 0a)", () => {
  const withCard = createQuizReducer(items, { withCard: true });
  const started = withCard(withCard(initialQuizState, { type: "start" }), { type: "begin" });
  const lastQuestion: QuizState = { ...started, index: 2, answers: { 1: 4, 2: 2 } };
  const complete = { 1: 4, 2: 2, 3: 5 };

  test("sem o cartão, a última resposta vai direto ao resultado (comportamento antigo)", () => {
    const done = reduce({ ...started, index: 2 }, { type: "answer", value: 5 });
    expect(done.phase).toBe("results");
  });

  test("com o cartão, a última resposta abre o cartão antes do resultado", () => {
    const done = withCard(lastQuestion, { type: "answer", value: 5 });
    expect(done).toEqual({ phase: "card", index: 2, answers: complete });
  });

  test("resposta extra durante o cartão é ignorada", () => {
    const card = withCard(lastQuestion, { type: "answer", value: 5 });
    expect(withCard(card, { type: "answer", value: 1 })).toBe(card);
  });

  test("ver sem guardar e guardar levam ao resultado, mantendo as respostas", () => {
    const card = withCard(lastQuestion, { type: "answer", value: 5 });
    expect(withCard(card, { type: "skip_card" })).toEqual({
      phase: "results",
      index: 2,
      answers: complete,
    });
    expect(withCard(card, { type: "card_saved" }).phase).toBe("results");
  });

  test("skip_card e card_saved fora do cartão não fazem nada", () => {
    expect(withCard(started, { type: "skip_card" })).toBe(started);
    expect(withCard(started, { type: "card_saved" })).toBe(started);
  });

  test("a faixa 'Guardar meu resultado' reabre o cartão a partir do resultado", () => {
    const results = withCard(withCard(lastQuestion, { type: "answer", value: 5 }), {
      type: "skip_card",
    });
    expect(withCard(results, { type: "open_card" }).phase).toBe("card");
    expect(withCard(started, { type: "open_card" })).toBe(started);
  });

  test("open_card não existe com o cartão desligado", () => {
    const results = reduce(
      { ...started, phase: "results", index: 2, answers: complete },
      {
        type: "open_card",
      },
    );
    expect(results.phase).toBe("results");
  });

  test("recarregar: sem decisão volta ao cartão; guardado ou 'ver sem guardar' vai ao resultado", () => {
    expect(
      withCard(initialQuizState, { type: "show_results", destination: "card", answers: complete }),
    ).toEqual({ phase: "card", index: 2, answers: complete });
    expect(
      withCard(initialQuizState, {
        type: "show_results",
        destination: "results",
        answers: complete,
      }),
    ).toEqual({ phase: "results", index: 2, answers: complete });
  });

  test("resultado já guardado vai ao resultado sem respostas no aparelho", () => {
    expect(withCard(initialQuizState, { type: "show_results", destination: "results" })).toEqual({
      phase: "results",
      index: 2,
      answers: {},
    });
  });

  test("show_results para o cartão rejeita respostas incompletas; só vale a partir da capa", () => {
    expect(
      withCard(initialQuizState, { type: "show_results", destination: "card", answers: { 1: 4 } }),
    ).toBe(initialQuizState);
    expect(
      withCard(started, { type: "show_results", destination: "results", answers: complete }),
    ).toBe(started);
  });

  test("show_results não existe com o cartão desligado", () => {
    expect(
      reduce(initialQuizState, { type: "show_results", destination: "results", answers: complete }),
    ).toBe(initialQuizState);
  });

  test("refazer volta à capa a partir do cartão e do resultado", () => {
    const card = withCard(lastQuestion, { type: "answer", value: 5 });
    expect(withCard(card, { type: "restart" })).toEqual(initialQuizState);
  });
});
