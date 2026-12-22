import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";

const embed = vi.hoisted(() => vi.fn());
const recordUsage = vi.hoisted(() => vi.fn());

vi.mock("ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("ai")>()),
  embed,
}));
vi.mock("@/integrations/ai/openai.server", () => ({ embeddingModel: () => ({}) }));
vi.mock("@/integrations/ai/usage.server", () => ({ recordUsage }));

const { searchKnowledge } = await import("./search.server");

const usage = { user_id: null, conversation_id: null, agent_version_id: 1 };

function fakeSupabase(result: () => Promise<{ data: unknown; error: unknown }>) {
  const rpc = Object.assign(result(), { abortSignal: () => result() });
  return { rpc: () => rpc } as unknown as SupabaseClient<Database>;
}

beforeEach(() => {
  embed.mockResolvedValue({ embedding: [0.1, 0.2], usage: { tokens: 12 } });
  recordUsage.mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  embed.mockReset();
  recordUsage.mockReset();
});

describe("searchKnowledge: registro do custo do embedding", () => {
  test("busca com sucesso registra o uso uma vez", async () => {
    const supabase = fakeSupabase(async () => ({ data: [], error: null }));
    await expect(searchKnowledge(supabase, "pergunta", usage)).resolves.toEqual({ results: [] });
    expect(recordUsage).toHaveBeenCalledTimes(1);
    expect(recordUsage).toHaveBeenCalledWith(
      expect.objectContaining({ feature: "embedding", status: "ok", input_tokens: 12 }),
    );
  });

  test("RPC falha: o embedding já cobrado continua registrado", async () => {
    const supabase = fakeSupabase(async () => ({ data: null, error: { code: "XX000" } }));
    await expect(searchKnowledge(supabase, "pergunta", usage)).rejects.toThrow(
      "Não foi possível consultar a base de conhecimento.",
    );
    expect(recordUsage).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalled();
  });

  test("prazo estoura depois do embed (RPC abortado): registra o uso e loga como aviso", async () => {
    const controller = new AbortController();
    controller.abort();
    const supabase = fakeSupabase(async () => ({ data: null, error: { code: "20" } }));
    await expect(searchKnowledge(supabase, "pergunta", usage, controller.signal)).rejects.toThrow();
    expect(recordUsage).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith("searchKnowledge: falha na busca vetorial", {
      code: "20",
    });
    expect(console.error).not.toHaveBeenCalled();
  });

  test("RPC que rejeita (rede) também registra o uso", async () => {
    const supabase = fakeSupabase(() => Promise.reject(new Error("rede")));
    await expect(searchKnowledge(supabase, "pergunta", usage)).rejects.toThrow("rede");
    expect(recordUsage).toHaveBeenCalledTimes(1);
  });
});
