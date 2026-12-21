import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  createTurnGuardOutcome,
  FILLER_AFTER_MS,
  FILLER_PHRASES,
  guardTurn,
  isRetryableModelError,
  RECOVERY_PHRASE,
  TURN_DEADLINE_MS,
  turnGuardErrorCode,
  type TurnGuardOptions,
} from "./turn-guard";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Fonte do modelo: cada passo é um texto (com atraso opcional) ou um erro. */
type Step = { text: string; afterMs?: number } | { error: Error; afterMs?: number };
async function* modelSource(steps: Step[], signal?: AbortSignal): AsyncGenerator<string> {
  for (const step of steps) {
    if (step.afterMs) await wait(step.afterMs);
    if (signal?.aborted) throw new DOMException("aborted", "AbortError");
    if ("error" in step) throw step.error;
    yield step.text;
  }
}

/** Fonte que nunca responde (modelo travado), mas respeita o abort como o SDK faz. */
async function* stuckSource(signal: AbortSignal): AsyncGenerator<string> {
  await new Promise<void>((_, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
  });
  yield "nunca";
}

function run(overrides: Partial<TurnGuardOptions> & Pick<TurnGuardOptions, "start">) {
  const outcome = createTurnGuardOutcome();
  const external = new AbortController();
  const spoken: string[] = [];
  const done = (async () => {
    const generator = guardTurn({
      signal: external.signal,
      outcome,
      random: () => 0,
      ...overrides,
    });
    for await (const text of generator) spoken.push(text);
  })();
  return { outcome, external, spoken, done };
}

describe("guarda anti-silêncio: modelo rápido", () => {
  test("repassa o texto sem frase de espera nem recuperação", async () => {
    const turn = run({
      start: (signal) =>
        modelSource([{ text: "Olá, " }, { text: "tudo bem?", afterMs: 200 }], signal),
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await turn.done;
    expect(turn.spoken).toEqual(["Olá, ", "tudo bem?"]);
    expect(turn.outcome).toEqual({
      filler: false,
      retried: false,
      recovery: null,
      partialError: null,
      modelError: null,
    });
    expect(turnGuardErrorCode(turn.outcome)).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  test("primeiro texto um instante antes do prazo não dispara a espera", async () => {
    const turn = run({
      start: (signal) => modelSource([{ text: "Oi", afterMs: FILLER_AFTER_MS - 1 }], signal),
    });
    await vi.advanceTimersByTimeAsync(FILLER_AFTER_MS + 100);
    await turn.done;
    expect(turn.spoken).toEqual(["Oi"]);
    expect(turn.outcome.filler).toBe(false);
  });
});

describe("guarda anti-silêncio: espera", () => {
  test("fala uma frase de espera e o texto real segue no mesmo turno", async () => {
    const turn = run({
      start: (signal) => modelSource([{ text: "Resposta real.", afterMs: 5_000 }], signal),
    });
    await vi.advanceTimersByTimeAsync(FILLER_AFTER_MS);
    expect(turn.spoken).toEqual([FILLER_PHRASES[0]]);
    await vi.advanceTimersByTimeAsync(2_000);
    await turn.done;
    expect(turn.spoken).toEqual([FILLER_PHRASES[0], "Resposta real."]);
    expect(turn.outcome.filler).toBe(true);
    expect(turn.outcome.recovery).toBeNull();
    expect(turnGuardErrorCode(turn.outcome)).toBeNull();
  });

  test("fala só uma vez por turno, mesmo com o modelo lento", async () => {
    const turn = run({
      start: (signal) =>
        modelSource(
          [
            { text: "a", afterMs: 5_000 },
            { text: "b", afterMs: 5_000 },
          ],
          signal,
        ),
    });
    await vi.advanceTimersByTimeAsync(12_000);
    await turn.done;
    expect(turn.spoken.filter((text) => FILLER_PHRASES.some((f) => f === text))).toHaveLength(1);
  });

  test("varia a frase conforme o sorteio", async () => {
    const picked = new Set<string>();
    for (const roll of [0, 0.4, 0.9]) {
      const turn = run({
        random: () => roll,
        start: (signal) => modelSource([{ text: "x", afterMs: 4_000 }], signal),
      });
      await vi.advanceTimersByTimeAsync(5_000);
      await turn.done;
      picked.add(turn.spoken[0]);
    }
    expect(picked.size).toBe(FILLER_PHRASES.length);
  });

  test("não fala a espera quando a pessoa interrompeu", async () => {
    const turn = run({
      start: (signal) => modelSource([{ text: "tarde demais", afterMs: 6_000 }], signal),
    });
    await vi.advanceTimersByTimeAsync(1_000);
    turn.external.abort();
    await vi.advanceTimersByTimeAsync(10_000);
    await turn.done;
    expect(turn.spoken).toEqual([]);
    expect(turn.outcome.filler).toBe(false);
    expect(turn.outcome.recovery).toBeNull();
  });
});

describe("guarda anti-silêncio: recuperação", () => {
  test("prazo total estourado sem texto: espera e depois a frase de recuperação", async () => {
    const turn = run({ start: (signal) => stuckSource(signal) });
    await vi.advanceTimersByTimeAsync(TURN_DEADLINE_MS);
    await turn.done;
    expect(turn.spoken).toEqual([FILLER_PHRASES[0], RECOVERY_PHRASE]);
    expect(turn.outcome.recovery).toBe("timeout");
    expect(turnGuardErrorCode(turn.outcome)).toBeNull(); // prazo: recovered = timeout, sem error_code
    expect(vi.getTimerCount()).toBe(0);
  });

  test("aborta a chamada do modelo quando o prazo estoura", async () => {
    let seen: AbortSignal | undefined;
    const turn = run({
      start: (signal) => {
        seen = signal;
        return stuckSource(signal);
      },
    });
    await vi.advanceTimersByTimeAsync(TURN_DEADLINE_MS);
    await turn.done;
    expect(seen?.aborted).toBe(true);
  });

  test("erro do modelo nas duas tentativas: frase de recuperação, sem lançar", async () => {
    const failed = vi.fn();
    const turn = run({
      onAttemptFailed: failed,
      start: (signal) => modelSource([{ error: new Error("overloaded") }], signal),
    });
    await vi.advanceTimersByTimeAsync(2_000);
    await turn.done;
    expect(turn.spoken).toEqual([RECOVERY_PHRASE]);
    expect(turn.outcome.recovery).toBe("model_error");
    expect(failed).toHaveBeenCalledTimes(2);
    expect(turnGuardErrorCode(turn.outcome)).toBe("Error");
  });

  test("modelo que termina sem nenhum texto também vira recuperação", async () => {
    const turn = run({ start: () => modelSource([]) });
    await vi.advanceTimersByTimeAsync(2_000);
    await turn.done;
    expect(turn.spoken).toEqual([RECOVERY_PHRASE]);
    expect(turn.outcome.recovery).toBe("model_error");
  });

  test("falha só na primeira tentativa: tenta de novo e fala o texto real", async () => {
    const attempts: number[] = [];
    const turn = run({
      start: (signal, attempt) => {
        attempts.push(attempt);
        return attempt === 1
          ? modelSource([{ error: new Error("529") }], signal)
          : modelSource([{ text: "Segunda deu certo." }], signal);
      },
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await turn.done;
    expect(attempts).toEqual([1, 2]);
    expect(turn.spoken).toEqual(["Segunda deu certo."]);
    expect(turn.outcome.retried).toBe(true);
    expect(turn.outcome.recovery).toBeNull();
    expect(turnGuardErrorCode(turn.outcome)).toBeNull(); // retried tem coluna própria
  });

  test("erro depois de o modelo já ter falado não ganha frase de recuperação", async () => {
    const turn = run({
      start: (signal) =>
        modelSource([{ text: "Começo da fala. " }, { error: new Error("rede") }], signal),
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await turn.done;
    expect(turn.spoken).toEqual(["Começo da fala. "]);
    expect(turn.outcome.recovery).toBeNull();
    expect(turnGuardErrorCode(turn.outcome)).toBe("Error");
  });

  test("erro com a pessoa já falando por cima: silêncio, sem recuperação", async () => {
    const turn = run({
      start: (signal) => modelSource([{ error: new Error("abortado"), afterMs: 500 }], signal),
    });
    turn.external.abort();
    await vi.advanceTimersByTimeAsync(2_000);
    await turn.done;
    expect(turn.spoken).toEqual([]);
    expect(turn.outcome.recovery).toBeNull();
  });
});

class ProviderError extends Error {
  constructor(readonly statusCode: number) {
    super(`status ${statusCode}`);
    this.name = "APICallError";
  }
}

/** Fonte que ignora o abort (pior caso): só termina quando alguém resolve `release`. */
function deafSource(): { source: AsyncIterable<string>; closed: () => boolean } {
  let isClosed = false;
  const source: AsyncIterable<string> = {
    [Symbol.asyncIterator]() {
      return {
        next: () => new Promise<IteratorResult<string>>(() => undefined),
        return: () => {
          isClosed = true;
          return Promise.resolve({ done: true, value: undefined });
        },
      };
    },
  };
  return { source, closed: () => isClosed };
}

describe("guarda anti-silêncio: prazo depois do texto", () => {
  test("prazo estoura depois do texto não corta a fala", async () => {
    const turn = run({
      start: (signal) =>
        modelSource(
          [
            { text: "Começo da resposta longa. " },
            { text: "Meio, bem depois do prazo. ", afterMs: TURN_DEADLINE_MS + 5_000 },
            { text: "Fim.", afterMs: 4_000 },
          ],
          signal,
        ),
    });
    await vi.advanceTimersByTimeAsync(TURN_DEADLINE_MS + 20_000);
    await turn.done;
    expect(turn.spoken).toEqual([
      "Começo da resposta longa. ",
      "Meio, bem depois do prazo. ",
      "Fim.",
    ]);
    expect(turn.outcome.recovery).toBeNull();
    expect(turn.outcome.partialError).toBeNull();
    expect(turnGuardErrorCode(turn.outcome)).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  test("sem texto ainda, o prazo continua valendo", async () => {
    const turn = run({ start: (signal) => stuckSource(signal) });
    await vi.advanceTimersByTimeAsync(TURN_DEADLINE_MS);
    await turn.done;
    expect(turn.outcome.recovery).toBe("timeout");
  });
});

describe("guarda anti-silêncio: a pessoa interrompe", () => {
  test("o signal da pessoa encerra o turno mesmo com uma fonte que ignora o abort", async () => {
    const { source, closed } = deafSource();
    const turn = run({ start: () => source });
    await vi.advanceTimersByTimeAsync(1_000);
    turn.external.abort();
    await vi.advanceTimersByTimeAsync(0);
    await turn.done; // sem o terceiro corredor, ficaria preso até o prazo de 15 s
    expect(turn.spoken).toEqual([]);
    expect(turn.outcome.recovery).toBeNull();
    expect(closed()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  test("signal já abortado ao começar: não chama o modelo de novo nem fala", async () => {
    const outcome = createTurnGuardOutcome();
    const external = new AbortController();
    external.abort();
    const spoken: string[] = [];
    for await (const text of guardTurn({
      signal: external.signal,
      outcome,
      start: () => deafSource().source,
    })) {
      spoken.push(text);
    }
    expect(spoken).toEqual([]);
    expect(outcome.recovery).toBeNull();
  });

  test("abortar durante a espera do retry não faz a segunda tentativa", async () => {
    const attempts: number[] = [];
    const turn = run({
      start: (signal, attempt) => {
        attempts.push(attempt);
        return modelSource([{ error: new Error("overloaded") }], signal);
      },
    });
    await vi.advanceTimersByTimeAsync(100); // primeira falhou, estamos no atraso de 400 ms
    turn.external.abort();
    await vi.advanceTimersByTimeAsync(2_000);
    await turn.done;
    expect(attempts).toEqual([1]);
    expect(turn.spoken).toEqual([]);
    expect(turn.outcome.recovery).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("guarda anti-silêncio: retry", () => {
  test("o atraso do retry respeita o prazo do turno", async () => {
    const attempts: number[] = [];
    const turn = run({
      deadlineMs: 300,
      retryDelayMs: 400,
      start: (signal, attempt) => {
        attempts.push(attempt);
        return modelSource([{ error: new Error("overloaded") }], signal);
      },
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await turn.done;
    expect(attempts).toEqual([1]);
    expect(turn.spoken).toEqual([RECOVERY_PHRASE]);
    expect(turn.outcome.recovery).toBe("timeout");
  });

  test.each([429, 500, 503, 529])("tenta de novo em %i", async (status) => {
    const attempts: number[] = [];
    const turn = run({
      start: (signal, attempt) => {
        attempts.push(attempt);
        return attempt === 1
          ? modelSource([{ error: new ProviderError(status) }], signal)
          : modelSource([{ text: "ok" }], signal);
      },
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await turn.done;
    expect(attempts).toEqual([1, 2]);
    expect(turn.spoken).toEqual(["ok"]);
  });

  test.each([400, 401, 403, 404, 422])(
    "não tenta de novo em %i: recupera na hora",
    async (status) => {
      const attempts: number[] = [];
      const turn = run({
        start: (signal, attempt) => {
          attempts.push(attempt);
          return modelSource([{ error: new ProviderError(status) }], signal);
        },
      });
      await vi.advanceTimersByTimeAsync(1_000);
      await turn.done;
      expect(attempts).toEqual([1]);
      expect(turn.spoken).toEqual([RECOVERY_PHRASE]);
      expect(turn.outcome.retried).toBe(false);
      expect(turnGuardErrorCode(turn.outcome)).toBe("APICallError");
    },
  );

  test("erro de rede (sem status) é retentável", () => {
    expect(isRetryableModelError(new TypeError("fetch failed"))).toBe(true);
    expect(isRetryableModelError(new ProviderError(408))).toBe(false);
    expect(isRetryableModelError(null)).toBe(true);
  });
});

describe("guarda anti-silêncio: consumidor encerra antes", () => {
  test("return() do consumidor fecha a fonte, aborta a tentativa e limpa os timers", async () => {
    let seen: AbortSignal | undefined;
    let sourceClosed = false;
    async function* source(signal: AbortSignal): AsyncGenerator<string> {
      seen = signal;
      try {
        yield "primeiro ";
        await wait(60_000);
        yield "nunca";
      } finally {
        sourceClosed = true;
      }
    }
    const generator = guardTurn({
      signal: new AbortController().signal,
      outcome: createTurnGuardOutcome(),
      start: (signal) => source(signal),
    });
    const first = await generator.next();
    expect(first.value).toBe("primeiro ");
    await generator.return(undefined);
    await vi.advanceTimersByTimeAsync(0);
    expect(seen?.aborted).toBe(true);
    expect(sourceClosed).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("turnGuardErrorCode", () => {
  test("turno normal não tem código", () => {
    expect(turnGuardErrorCode(createTurnGuardOutcome())).toBeNull();
  });

  test("filler e retried sozinhos não são erro", () => {
    expect(
      turnGuardErrorCode({ ...createTurnGuardOutcome(), filler: true, retried: true }),
    ).toBeNull();
  });

  test("modelo que falhou e depois deu certo não deixa error_code", () => {
    expect(
      turnGuardErrorCode({
        ...createTurnGuardOutcome(),
        retried: true,
        modelError: new Error("529"),
      }),
    ).toBeNull();
  });

  test("cabe no limite de 60 caracteres do banco", () => {
    const code = turnGuardErrorCode({
      ...createTurnGuardOutcome(),
      partialError: new (class extends Error {
        override name = "X".repeat(100);
      })(),
    });
    expect(code?.length).toBeLessThanOrEqual(60);
  });
});
