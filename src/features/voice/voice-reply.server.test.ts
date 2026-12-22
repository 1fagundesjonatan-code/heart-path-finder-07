import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { buildInstructions } from "@/features/agent/domain/build-instructions";
import type { Database } from "@/integrations/supabase/types";
import {
  callerBlock,
  createActiveVersionLoader,
  MAX_STEPS,
  toolsOffAfterFirstStep,
} from "./voice-reply.server";

const caller = { key: "5511999990000", firstName: "Ana" };
const version = { persona: "Persona do Guia.", typeGuides: { "4": "GUIA-DO-TIPO-4" } };

function instructionsFor(enneagramType: number | null, isReturning = false): string {
  return [
    buildInstructions({
      version,
      channel: "voice",
      enneagramType,
      examples: [],
      knowledgeAvailable: false,
      crisis: false,
      maxChars: 32_000,
    }),
    callerBlock(caller, isReturning, enneagramType),
  ].join("\n\n");
}

describe("instruções da ligação sem tipo", () => {
  const out = instructionsFor(null);

  test("pedem para perguntar pelo teste e usar o tipo dito na conversa", () => {
    expect(out).toContain("pergunte de forma natural se a pessoa já fez o teste do Eneagrama");
    expect(out).toContain("use o que ela disse");
  });

  test("proíbem supor tipo e não trazem guia nem tipo citado", () => {
    expect(out).toContain("Nunca suponha nem cite um tipo");
    expect(out).not.toContain("GUIA-DO-TIPO-4");
    expect(out).not.toContain("Guia do tipo");
    expect(out).not.toMatch(/é o \d/);
  });

  test("não afirma que a pessoa acabou de concluir o teste", () => {
    expect(out).not.toContain("logo depois que a pessoa concluiu");
  });

  test("vale também para quem já ligou antes", () => {
    expect(instructionsFor(null, true)).toContain("pergunte de forma natural");
  });
});

describe("instruções da ligação com tipo", () => {
  const out = instructionsFor(4);

  test("usam o tipo e dizem que veio do teste", () => {
    expect(out).toContain("é o 4, segundo o resultado do teste");
    expect(out).toContain("GUIA-DO-TIPO-4");
  });

  test("não pedem para perguntar pelo teste", () => {
    expect(out).not.toContain("pergunte de forma natural");
  });
});

describe("leitura da versão ativa no caminho da fala", () => {
  const row = { id: 7, persona: "p", type_guides: {}, identity: {}, knowledge_enabled: false };

  function fakeAdmin(read: () => Promise<{ data: unknown; error: unknown }>) {
    const maybeSingle = vi.fn(read);
    const admin = {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }),
    } as unknown as SupabaseClient<Database>;
    return { admin, maybeSingle };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("carrega e guarda em cache dentro do TTL", async () => {
    const { admin, maybeSingle } = fakeAdmin(async () => ({ data: row, error: null }));
    const load = createActiveVersionLoader(admin);
    expect((await load())?.id).toBe(7);
    expect((await load())?.id).toBe(7);
    expect(maybeSingle).toHaveBeenCalledTimes(1);
  });

  test("banco travado: sem cache devolve null depois de 1,5 s e registra o erro sem dados", async () => {
    const { admin } = fakeAdmin(() => new Promise(() => undefined));
    const load = createActiveVersionLoader(admin);
    const result = load();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(await result).toBeNull();
    expect(console.error).toHaveBeenCalledWith("voz: leitura da versão ativa falhou", {
      reason: "timeout",
    });
  });

  test("banco falha depois do cache vencer: serve a última versão conhecida", async () => {
    let fail = false;
    const { admin } = fakeAdmin(async () =>
      fail ? { data: null, error: new Error("db") } : { data: row, error: null },
    );
    const load = createActiveVersionLoader(admin);
    await load();
    fail = true;
    await vi.advanceTimersByTimeAsync(61_000);
    expect((await load())?.id).toBe(7);
    expect(console.error).toHaveBeenCalledWith("voz: leitura da versão ativa falhou", {
      reason: "error",
    });
  });

  test("sem versão ativa no banco devolve null sem tratar como falha", async () => {
    const { admin } = fakeAdmin(async () => ({ data: null, error: null }));
    const load = createActiveVersionLoader(admin);
    expect(await load()).toBeNull();
    expect(console.error).not.toHaveBeenCalled();
  });
});

describe("ferramentas por passo (no máximo uma busca por turno)", () => {
  test("o turno tem 2 passos", () => {
    expect(MAX_STEPS).toBe(2);
  });

  test("o primeiro passo (índice 0) mantém as ferramentas disponíveis", () => {
    expect(toolsOffAfterFirstStep({ stepNumber: 0 })).toBeUndefined();
  });

  test("o segundo passo (índice 1) desliga as ferramentas: o modelo só fala", () => {
    expect(toolsOffAfterFirstStep({ stepNumber: 1 })).toEqual({ toolChoice: "none" });
  });

  test("passos além do limite continuam sem ferramentas", () => {
    expect(toolsOffAfterFirstStep({ stepNumber: 5 })).toEqual({ toolChoice: "none" });
  });
});

describe("callerBlock com o relógio da ligação", () => {
  const ana = { key: "5511999990000", firstName: "Ana" };

  test("sem aviso o bloco não muda", () => {
    expect(callerBlock(ana, false, 4)).toBe(callerBlock(ana, false, 4, null));
    expect(callerBlock(ana, false, 4)).not.toContain("tempo máximo");
  });

  test("no primeiro turno depois dos 27 min manda avisar, uma vez", () => {
    expect(callerBlock(ana, false, 4, "warn_now")).toContain("Faltam uns 3 minutos");
  });

  test("nos turnos seguintes manda não repetir o aviso", () => {
    const block = callerBlock(ana, false, 4, "already_warned");
    expect(block).toContain("Não repita o aviso");
    expect(block).not.toContain("Faltam uns 3 minutos");
  });
});
