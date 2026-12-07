import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, test, vi } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import type { LeadStage } from "@/shared/lead-stage";
import { createLeadToolsFactory, type ProfessionalNotifier } from "./lead-tools.server";

const LEAD_ID = "lead-1";
const PRO_ID = "6f1c7b52-4f0e-4d8e-9a43-0d3c1c1f6a10";
const OTHER_ID = "0a5b9f0e-6b0a-4a52-8f2f-3f7d2e9f1b22";

type RpcResult = { data: unknown; error: { code: string } | null };
type Candidate = {
  user_id: string;
  full_name: string;
  bio: string;
  specialty_slugs: string[];
  whatsapp_phone: string | null;
  weekly_lead_capacity: number;
  recent_handoffs: number;
  slot_count: number;
};

const candidate = (overrides: Partial<Candidate> = {}): Candidate => ({
  user_id: PRO_ID,
  full_name: "Dra. Ana",
  bio: "Psicóloga",
  specialty_slugs: ["anxiety"],
  whatsapp_phone: "5511999990000",
  weekly_lead_capacity: 5,
  recent_handoffs: 0,
  slot_count: 3,
  ...overrides,
});

function setup({
  stage = "qualifying",
  notifier = null as ProfessionalNotifier | null,
  candidates = [candidate()],
  changeStageResult = true,
  specialties = [{ slug: "anxiety", label: "Ansiedade" }],
}: {
  stage?: LeadStage;
  notifier?: ProfessionalNotifier | null;
  candidates?: Candidate[];
  changeStageResult?: boolean;
  specialties?: { slug: string; label: string }[];
} = {}) {
  const rpc = vi.fn(async (name: string, _args?: unknown): Promise<RpcResult> => {
    if (name === "crm_change_stage") return { data: changeStageResult, error: null };
    if (name === "crm_professional_candidates") return { data: candidates, error: null };
    return { data: null, error: null };
  });
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: async () => ({ data: specialties, error: null }),
    maybeSingle: async () => ({
      data: { whatsapp_contacts: { display_name: "Maria" } },
      error: null,
    }),
  };
  const admin = { rpc, from: () => builder } as unknown as SupabaseClient<Database>;
  const factory = createLeadToolsFactory({ admin, notifier });
  const bundle = factory({ conversationId: "conv-1", lead: { id: LEAD_ID, stage } });

  async function run(name: string, input: unknown) {
    const { tools } = await bundle;
    const execute = tools[name]!.execute as (input: unknown, options: unknown) => Promise<unknown>;
    return execute(input, { toolCallId: "t", messages: [] });
  }
  const callsOf = (name: string) => rpc.mock.calls.filter(([n]) => n === name);
  return { rpc, run, bundle, callsOf };
}

afterEach(() => vi.restoreAllMocks());

describe("setLeadStage", () => {
  test("new para qualifying é recusado sem chamar o banco", async () => {
    const s = setup({ stage: "new" });
    expect(await s.run("setLeadStage", { stage: "qualifying" })).toEqual({
      ok: false,
      reason: "transition_not_allowed",
    });
    expect(s.callsOf("crm_change_stage")).toHaveLength(0);
  });

  test("new para onboarding chama a função com expected_from e ator agent", async () => {
    const s = setup({ stage: "new" });
    expect(await s.run("setLeadStage", { stage: "onboarding", summary: "resumo" })).toEqual({
      ok: true,
    });
    expect(s.callsOf("crm_change_stage")[0]![1]).toMatchObject({
      p_lead_id: LEAD_ID,
      p_expected_from: "new",
      p_to: "onboarding",
      p_actor: "agent",
      p_summary: "resumo",
    });
  });

  test("encadeia no mesmo turno: onboarding depois qualifying", async () => {
    const s = setup({ stage: "new" });
    await s.run("setLeadStage", { stage: "onboarding" });
    await s.run("setLeadStage", { stage: "qualifying" });
    expect(s.callsOf("crm_change_stage")[1]![1]).toMatchObject({ p_expected_from: "onboarding" });
  });

  test("função devolvendo false vira stale_stage", async () => {
    const s = setup({ stage: "new", changeStageResult: false });
    expect(await s.run("setLeadStage", { stage: "onboarding" })).toEqual({
      ok: false,
      reason: "stale_stage",
    });
  });

  test("erro do banco lança sem vazar o conteúdo", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const s = setup({ stage: "new" });
    s.rpc.mockResolvedValueOnce({ data: null, error: { code: "XX000" } });
    await expect(s.run("setLeadStage", { stage: "onboarding" })).rejects.toThrow();
  });
});

describe("findAvailableProfessionals", () => {
  test("sem notificador devolve vazio sem consultar candidatos", async () => {
    const s = setup();
    expect(await s.run("findAvailableProfessionals", { specialty: "anxiety" })).toEqual({
      professionals: [],
    });
    expect(s.callsOf("crm_professional_candidates")).toHaveLength(0);
  });

  test("vazio em qualifying marca atenção (sem notificador e sem ranking)", async () => {
    for (const notifier of [null, { notifyNewLead: vi.fn() }]) {
      const s = setup({ notifier, candidates: [] });
      await s.run("findAvailableProfessionals", { specialty: "anxiety" });
      expect(s.callsOf("crm_set_attention").map(([, args]) => args)).toEqual([
        { p_lead_id: LEAD_ID, p_reason: "no_professional_available" },
      ]);
    }
  });

  test("vazio fora de qualifying e com resultado não marcam atenção", async () => {
    const early = setup({ stage: "onboarding", notifier: null });
    await early.run("findAvailableProfessionals", { specialty: "anxiety" });
    const found = setup({ notifier: { notifyNewLead: vi.fn() } });
    await found.run("findAvailableProfessionals", { specialty: "anxiety" });
    expect(early.callsOf("crm_set_attention")).toHaveLength(0);
    expect(found.callsOf("crm_set_attention")).toHaveLength(0);
  });

  test("sem candidatos devolve vazio", async () => {
    const s = setup({ notifier: { notifyNewLead: vi.fn() }, candidates: [] });
    expect(await s.run("findAvailableProfessionals", { specialty: "anxiety" })).toEqual({
      professionals: [],
    });
  });

  test("devolve o ranking sem telefone", async () => {
    const s = setup({ notifier: { notifyNewLead: vi.fn() } });
    expect(await s.run("findAvailableProfessionals", { specialty: "anxiety" })).toEqual({
      professionals: [{ id: PRO_ID, name: "Dra. Ana", specialties: ["anxiety"], bio: "Psicóloga" }],
    });
  });
});

describe("handOffToProfessional", () => {
  const input = { professionalId: PRO_ID, specialty: "anxiety", summary: "Busca apoio" };

  test("sem notificador marca atenção, mantém a etapa e é idempotente na chamada", async () => {
    const s = setup();
    expect(await s.run("handOffToProfessional", input)).toEqual({
      ok: false,
      reason: "no_professional_available",
    });
    await s.run("handOffToProfessional", input);
    expect(s.callsOf("crm_change_stage")).toHaveLength(0);
    expect(s.callsOf("crm_set_attention").map(([, args]) => args)).toEqual([
      { p_lead_id: LEAD_ID, p_reason: "no_professional_available" },
      { p_lead_id: LEAD_ID, p_reason: "no_professional_available" },
    ]);
  });

  test("sem candidatos marca atenção", async () => {
    const s = setup({ notifier: { notifyNewLead: vi.fn() }, candidates: [] });
    expect(await s.run("handOffToProfessional", input)).toEqual({
      ok: false,
      reason: "no_professional_available",
    });
    expect(s.callsOf("crm_set_attention")).toHaveLength(1);
  });

  test("professionalId fora do ranking é rejeitado", async () => {
    const s = setup({ notifier: { notifyNewLead: vi.fn() } });
    expect(await s.run("handOffToProfessional", { ...input, professionalId: OTHER_ID })).toEqual({
      ok: false,
      reason: "professional_not_eligible",
    });
    expect(s.callsOf("crm_change_stage")).toHaveLength(0);
  });

  test("fora de qualifying é recusado", async () => {
    const s = setup({ stage: "onboarding", notifier: { notifyNewLead: vi.fn() } });
    expect(await s.run("handOffToProfessional", input)).toEqual({
      ok: false,
      reason: "transition_not_allowed",
    });
  });

  test("caminho feliz muda a etapa e depois avisa o profissional", async () => {
    const order: string[] = [];
    const notifier = {
      notifyNewLead: vi.fn(async () => {
        order.push("notify");
      }),
    };
    const s = setup({ notifier });
    s.rpc.mockImplementation(async (name: string, _args?: unknown) => {
      order.push(name);
      if (name === "crm_change_stage") return { data: true, error: null };
      return { data: [candidate()], error: null };
    });
    expect(await s.run("handOffToProfessional", input)).toEqual({ ok: true });
    expect(order).toEqual(["crm_professional_candidates", "crm_change_stage", "notify"]);
    expect(s.callsOf("crm_change_stage")[0]![1]).toMatchObject({
      p_expected_from: "qualifying",
      p_to: "handed_off",
      p_professional_id: PRO_ID,
      p_specialty: "anxiety",
    });
    expect(notifier.notifyNewLead).toHaveBeenCalledWith({
      leadId: LEAD_ID,
      professionalId: PRO_ID,
      phone: "5511999990000",
      leadName: "Maria",
    });
  });

  test("etapa mudou por outro lado: stale_stage e ninguém é avisado", async () => {
    const notifier = { notifyNewLead: vi.fn() };
    const s = setup({ notifier, changeStageResult: false });
    expect(await s.run("handOffToProfessional", input)).toEqual({
      ok: false,
      reason: "stale_stage",
    });
    expect(notifier.notifyNewLead).not.toHaveBeenCalled();
  });

  test("falha do notificador marca atenção", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const notifier = { notifyNewLead: vi.fn().mockRejectedValue(new Error("meta fora")) };
    const s = setup({ notifier });
    await s.run("handOffToProfessional", input);
    expect(s.callsOf("crm_set_attention")[0]![1]).toEqual({
      p_lead_id: LEAD_ID,
      p_reason: "no_professional_available",
    });
  });
});

describe("closeLead", () => {
  test("encerra com o motivo", async () => {
    const s = setup({ stage: "qualifying" });
    expect(await s.run("closeLead", { reason: "out_of_profile" })).toEqual({ ok: true });
    expect(s.callsOf("crm_change_stage")[0]![1]).toMatchObject({
      p_to: "closed",
      p_closed_reason: "out_of_profile",
      p_expected_from: "qualifying",
    });
  });

  test("lead já encerrado é recusado", async () => {
    const s = setup({ stage: "closed" });
    expect(await s.run("closeLead", { reason: "served" })).toEqual({
      ok: false,
      reason: "transition_not_allowed",
    });
  });
});

describe("pacote", () => {
  test("traz roteiro com as especialidades e as quatro ferramentas", async () => {
    const s = setup();
    const { tools, instructions } = await s.bundle;
    expect(Object.keys(tools).sort()).toEqual([
      "closeLead",
      "findAvailableProfessionals",
      "handOffToProfessional",
      "setLeadStage",
    ]);
    expect(instructions).toContain("anxiety: Ansiedade");
  });

  test("sem especialidades não expõe busca nem encaminhamento", async () => {
    const s = setup({ specialties: [] });
    const { tools } = await s.bundle;
    expect(Object.keys(tools).sort()).toEqual(["closeLead", "setLeadStage"]);
  });
});
