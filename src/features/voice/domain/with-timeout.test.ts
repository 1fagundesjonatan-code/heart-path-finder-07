import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { readOrFallback, TimeoutError, withTimeout } from "./with-timeout";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("withTimeout", () => {
  test("devolve o valor quando a tarefa termina antes", async () => {
    await expect(withTimeout(Promise.resolve(7), 1_500)).resolves.toBe(7);
    expect(vi.getTimerCount()).toBe(0);
  });

  test("rejeita com TimeoutError quando passa do limite", async () => {
    const slow = new Promise<number>(() => undefined);
    const result = withTimeout(slow, 1_500);
    const assertion = expect(result).rejects.toBeInstanceOf(TimeoutError);
    await vi.advanceTimersByTimeAsync(1_500);
    await assertion;
  });

  test("não estoura um instante antes do limite", async () => {
    const task = new Promise<string>((resolve) => setTimeout(() => resolve("ok"), 1_499));
    const result = withTimeout(task, 1_500);
    await vi.advanceTimersByTimeAsync(1_499);
    await expect(result).resolves.toBe("ok");
  });

  test("propaga o erro da própria tarefa", async () => {
    await expect(withTimeout(Promise.reject(new Error("boom")), 1_500)).rejects.toThrow("boom");
  });
});

describe("readOrFallback", () => {
  test("devolve o valor lido sem avisar falha", async () => {
    const onFailure = vi.fn();
    await expect(readOrFallback(Promise.resolve([1]), 1_500, [], onFailure)).resolves.toEqual([1]);
    expect(onFailure).not.toHaveBeenCalled();
  });

  test("em timeout devolve o fallback e avisa 'timeout'", async () => {
    const onFailure = vi.fn();
    const result = readOrFallback(
      new Promise<number | null>(() => undefined),
      1_500,
      null,
      onFailure,
    );
    await vi.advanceTimersByTimeAsync(1_500);
    await expect(result).resolves.toBeNull();
    expect(onFailure).toHaveBeenCalledWith("timeout");
  });

  test("em erro devolve o fallback e avisa 'error'", async () => {
    const onFailure = vi.fn();
    const result = await readOrFallback(Promise.reject(new Error("db")), 1_500, [], onFailure);
    expect(result).toEqual([]);
    expect(onFailure).toHaveBeenCalledWith("error");
  });

  test("tarefa que resolve depois do timeout não muda o resultado nem gera rejeição solta", async () => {
    const onFailure = vi.fn();
    const late = new Promise<string>((resolve) => setTimeout(() => resolve("tarde"), 3_000));
    const result = readOrFallback(late, 1_500, "fallback", onFailure);
    await vi.advanceTimersByTimeAsync(1_500);
    await expect(result).resolves.toBe("fallback");
    await vi.advanceTimersByTimeAsync(2_000);
  });
});
