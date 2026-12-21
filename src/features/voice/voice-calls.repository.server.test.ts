import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, test, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import { createVoiceCallsRepository, VoiceStoreError } from "./voice-calls.repository.server";

type Result = { data?: unknown; error: { code?: string; message: string } | null };

/** Cliente Supabase falso: registra cada operação e devolve o resultado fixo da tabela/RPC. */
function fakeClient(results: Record<string, Result> = {}) {
  const calls: { table: string; op: string; args: unknown[] }[] = [];
  const resultFor = (key: string): Result => results[key] ?? { data: null, error: null };
  const builder = (table: string) => {
    const chain = {
      upsert: (...args: unknown[]) => {
        calls.push({ table, op: "upsert", args });
        return Promise.resolve(resultFor(`${table}.upsert`));
      },
      insert: (...args: unknown[]) => {
        calls.push({ table, op: "insert", args });
        return Promise.resolve(resultFor(`${table}.insert`));
      },
      update: (...args: unknown[]) => {
        calls.push({ table, op: "update", args });
        return { eq: () => Promise.resolve(resultFor(`${table}.update`)) };
      },
      select: (...args: unknown[]) => {
        calls.push({ table, op: "select", args });
        return {
          eq: () => ({ single: () => Promise.resolve(resultFor(`${table}.select`)) }),
        };
      },
    };
    return chain;
  };
  const rpc = vi.fn((name: string, args: unknown) => {
    calls.push({ table: name, op: "rpc", args: [args] });
    return Promise.resolve(resultFor(`rpc.${name}`));
  });
  const client = { from: builder, rpc } as unknown as SupabaseClient<Database>;
  return { client, calls, rpc };
}

const caller = { key: "5511999999999", firstName: "Ana" };

describe("openCall", () => {
  test("faz upsert sem sobrescrever e devolve o id da ligação", async () => {
    const { client, calls } = fakeClient({
      "voice_calls.select": { data: { id: "call-1" }, error: null },
    });
    const id = await createVoiceCallsRepository(client).openCall({
      conversationId: "conv_1",
      caller,
      enneagramType: 4,
      platform: "web",
      startedAt: new Date("2026-12-19T12:00:00.000Z"),
      consentVersion: "2026-12-21",
    });
    expect(id).toBe("call-1");
    expect(calls[0]).toMatchObject({ table: "voice_calls", op: "upsert" });
    expect(calls[0]?.args[0]).toMatchObject({
      conversation_id: "conv_1",
      caller_phone: caller.key,
      enneagram_type: 4,
    });
    expect(calls[0]?.args[1]).toEqual({ onConflict: "conversation_id", ignoreDuplicates: true });
  });

  test("falha do banco vira VoiceStoreError sem a mensagem original", async () => {
    const { client } = fakeClient({
      "voice_calls.upsert": {
        error: { code: "23514", message: "Failing row contains (5511999999999, Ana)" },
      },
    });
    const promise = createVoiceCallsRepository(client).openCall({
      conversationId: "conv_1",
      caller,
      enneagramType: null,
      platform: null,
      startedAt: new Date(),
      consentVersion: null,
    });
    await expect(promise).rejects.toBeInstanceOf(VoiceStoreError);
    await expect(promise).rejects.toThrow(/23514/);
    await expect(promise).rejects.not.toThrow(/5511999999999/);
  });
});

describe("recordTurn", () => {
  const turn = {
    startedAt: new Date("2026-12-19T12:00:00.000Z"),
    firstTextMs: 500,
    totalMs: 1500,
    steps: 1,
    knowledgeCalls: 0,
    knowledgeMs: 0,
    interrupted: false,
    errorCode: null,
    filler: false,
    retried: false,
    recovered: null,
    model: "claude-sonnet-5-5",
  };

  test("turno já gravado (23505 de uma tentativa anterior cuja resposta se perdeu) conta como sucesso", async () => {
    const { client } = fakeClient({
      "voice_call_turns.insert": { error: { code: "23505", message: "duplicate" } },
    });
    await expect(
      createVoiceCallsRepository(client).recordTurn("call-1", 2, turn),
    ).resolves.toBeUndefined();
  });

  test("outro erro continua subindo", async () => {
    const { client } = fakeClient({
      "voice_call_turns.insert": { error: { code: "23514", message: "check" } },
    });
    await expect(createVoiceCallsRepository(client).recordTurn("call-1", 2, turn)).rejects.toThrow(
      /23514/,
    );
  });

  test("insere a linha montada em voice_call_turns", async () => {
    const { client, calls } = fakeClient();
    await createVoiceCallsRepository(client).recordTurn("call-1", 2, {
      startedAt: new Date("2026-12-19T12:00:00.000Z"),
      firstTextMs: 500,
      totalMs: 1500,
      steps: 1,
      knowledgeCalls: 0,
      knowledgeMs: 0,
      interrupted: true,
      errorCode: null,
      filler: false,
      retried: false,
      recovered: null,
      model: "claude-sonnet-5-5",
    });
    expect(calls[0]).toMatchObject({ table: "voice_call_turns", op: "insert" });
    expect(calls[0]?.args[0]).toMatchObject({
      call_id: "call-1",
      turn_index: 2,
      interrupted: true,
    });
  });
});

describe("closeCall", () => {
  const base = {
    callId: "call-1",
    endedAt: new Date("2026-12-19T12:05:00.000Z"),
    signals: { cleanClose: true, sessionError: false },
  };

  test("grava a transcrição e fecha a ligação", async () => {
    const { client, calls } = fakeClient();
    await createVoiceCallsRepository(client).closeCall({
      ...base,
      transcript: [{ role: "user", content: "oi" }],
    });
    expect(calls.map((call) => `${call.table}.${call.op}`)).toEqual([
      "voice_call_transcripts.insert",
      "voice_calls.update",
    ]);
    expect(calls[1]?.args[0]).toMatchObject({ end_reason: "user_hangup" });
  });

  test("sem transcrição não grava a tabela de transcrições, mas fecha a ligação", async () => {
    const { client, calls } = fakeClient();
    await createVoiceCallsRepository(client).closeCall({ ...base, transcript: [] });
    expect(calls.map((call) => `${call.table}.${call.op}`)).toEqual(["voice_calls.update"]);
  });

  test("transcrição já existente (23505) é atualizada em vez de falhar", async () => {
    const { client, calls } = fakeClient({
      "voice_call_transcripts.insert": { error: { code: "23505", message: "duplicate" } },
    });
    await createVoiceCallsRepository(client).closeCall({
      ...base,
      transcript: [{ role: "user", content: "oi" }],
    });
    expect(calls.map((call) => `${call.table}.${call.op}`)).toEqual([
      "voice_call_transcripts.insert",
      "voice_call_transcripts.update",
      "voice_calls.update",
    ]);
  });

  test("transcrição recusada pelo banco por falta de consentimento (23514) não é falha", async () => {
    const { client, calls } = fakeClient({
      "voice_call_transcripts.insert": { error: { code: "23514", message: "sem consentimento" } },
    });
    await expect(
      createVoiceCallsRepository(client).closeCall({
        ...base,
        transcript: [{ role: "user", content: "oi" }],
      }),
    ).resolves.toBeUndefined();
    expect(calls.some((call) => call.table === "voice_calls" && call.op === "update")).toBe(true);
  });

  test("falha na transcrição ainda fecha a ligação e depois lança", async () => {
    const { client, calls } = fakeClient({
      "voice_call_transcripts.insert": { error: { code: "42501", message: "denied" } },
    });
    await expect(
      createVoiceCallsRepository(client).closeCall({
        ...base,
        transcript: [{ role: "user", content: "oi" }],
      }),
    ).rejects.toThrow(/42501/);
    expect(calls.some((call) => call.table === "voice_calls" && call.op === "update")).toBe(true);
  });
});

describe("recordAttempt", () => {
  const attempt = {
    outcome: "token_error" as const,
    platform: "ios" as const,
    errorCode: "ElevenLabsError",
    conversationId: null,
    phoneHash: "a".repeat(64),
  };

  test("insere a linha em voice_call_attempts", async () => {
    const { client, calls } = fakeClient();
    await createVoiceCallsRepository(client).recordAttempt(attempt);
    expect(calls[0]).toMatchObject({ table: "voice_call_attempts", op: "insert" });
    expect(calls[0]?.args[0]).toEqual({
      outcome: "token_error",
      platform: "ios",
      error_code: "ElevenLabsError",
      conversation_id: null,
      phone_hash: "a".repeat(64),
    });
  });

  test("falha vira VoiceStoreError", async () => {
    const { client } = fakeClient({
      "voice_call_attempts.insert": { error: { code: "42501", message: "denied" } },
    });
    await expect(createVoiceCallsRepository(client).recordAttempt(attempt)).rejects.toBeInstanceOf(
      VoiceStoreError,
    );
  });
});

describe("recentTurns", () => {
  test("chama a RPC com os parâmetros e valida o formato", async () => {
    const { client, rpc } = fakeClient({
      "rpc.voice_recent_turns": {
        data: [
          { role: "user", content: "oi" },
          { role: "assistant", content: "olá" },
        ],
        error: null,
      },
    });
    const turns = await createVoiceCallsRepository(client).recentTurns({
      phone: caller.key,
      limit: 40,
      excludeConversationId: "conv_1",
    });
    expect(rpc).toHaveBeenCalledWith("voice_recent_turns", {
      p_phone: caller.key,
      p_limit: 40,
      p_exclude_conversation: "conv_1",
    });
    expect(turns).toHaveLength(2);
  });

  test("rejeita papel desconhecido vindo do banco", async () => {
    const { client } = fakeClient({
      "rpc.voice_recent_turns": { data: [{ role: "system", content: "x" }], error: null },
    });
    await expect(
      createVoiceCallsRepository(client).recentTurns({ phone: caller.key, limit: 10 }),
    ).rejects.toThrow();
  });
});

describe("callerEnneagramType", () => {
  test("chama a RPC com o telefone e devolve o tipo do teste", async () => {
    const { client, rpc } = fakeClient({
      "rpc.voice_caller_assessment": { data: [{ primary_type: 7 }], error: null },
    });
    await expect(createVoiceCallsRepository(client).callerEnneagramType(caller.key)).resolves.toBe(
      7,
    );
    expect(rpc).toHaveBeenCalledWith("voice_caller_assessment", { p_phone: caller.key });
  });

  test.each([
    ["sem linhas", []],
    ["tipo nulo", [{ primary_type: null }]],
  ])("%s vira null", async (_name, data) => {
    const { client } = fakeClient({ "rpc.voice_caller_assessment": { data, error: null } });
    await expect(
      createVoiceCallsRepository(client).callerEnneagramType(caller.key),
    ).resolves.toBeNull();
  });

  test("tipo fora de 1 a 9 é rejeitado", async () => {
    const { client } = fakeClient({
      "rpc.voice_caller_assessment": { data: [{ primary_type: 12 }], error: null },
    });
    await expect(
      createVoiceCallsRepository(client).callerEnneagramType(caller.key),
    ).rejects.toThrow();
  });

  test("erro do banco vira VoiceStoreError sem o telefone", async () => {
    const { client } = fakeClient({
      "rpc.voice_caller_assessment": {
        error: { code: "42501", message: "denied for 5511999999999" },
      },
    });
    const promise = createVoiceCallsRepository(client).callerEnneagramType(caller.key);
    await expect(promise).rejects.toBeInstanceOf(VoiceStoreError);
    await expect(promise).rejects.not.toThrow(/5511999999999/);
  });
});
