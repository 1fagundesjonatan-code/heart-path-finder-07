import { describe, expect, test, vi } from "vitest";
import { retryWithBackoff } from "./retry";

const noSleep = () => Promise.resolve();

describe("retryWithBackoff", () => {
  test("sucesso na primeira tentativa não espera", async () => {
    const sleep = vi.fn(noSleep);
    const task = vi.fn(async () => "ok");
    await expect(retryWithBackoff(task, { delaysMs: [10, 20], sleep })).resolves.toBe("ok");
    expect(task).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test("repete com a espera de cada tentativa até dar certo", async () => {
    const sleep = vi.fn(noSleep);
    const task = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("a"))
      .mockRejectedValueOnce(new Error("b"))
      .mockResolvedValue("ok");
    await expect(retryWithBackoff(task, { delaysMs: [10, 20], sleep })).resolves.toBe("ok");
    expect(sleep.mock.calls).toEqual([[10], [20]]);
  });

  test("esgotadas as tentativas, lança o último erro", async () => {
    const task = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("primeiro"))
      .mockRejectedValueOnce(new Error("segundo"))
      .mockRejectedValueOnce(new Error("terceiro"));
    await expect(retryWithBackoff(task, { delaysMs: [1, 1], sleep: noSleep })).rejects.toThrow(
      "terceiro",
    );
    expect(task).toHaveBeenCalledTimes(3);
  });

  test("erro que não vale repetir sobe na hora", async () => {
    const task = vi.fn(async () => {
      throw new Error("constraint");
    });
    await expect(
      retryWithBackoff(task, { delaysMs: [1, 1], sleep: noSleep, shouldRetry: () => false }),
    ).rejects.toThrow("constraint");
    expect(task).toHaveBeenCalledTimes(1);
  });

  test("sem esperas configuradas é uma tentativa só", async () => {
    const task = vi.fn(async () => {
      throw new Error("x");
    });
    await expect(retryWithBackoff(task, { delaysMs: [] })).rejects.toThrow("x");
    expect(task).toHaveBeenCalledTimes(1);
  });

  test("avisa onRetry com o erro e o número da tentativa que falhou", async () => {
    const onRetry = vi.fn();
    const failure = new Error("rede");
    const task = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValue("ok");
    await retryWithBackoff(task, { delaysMs: [1], sleep: noSleep, onRetry });
    expect(onRetry).toHaveBeenCalledWith(failure, 1);
  });
});
