import { describe, expect, test } from "vitest";
import {
  ECHO_PAUSE_MS,
  getLeadStageSkipReason,
  getSkipReason,
  pauseUntilAfterEcho,
  type ReplyGateInput,
} from "./gate";

const now = new Date("2026-12-02T12:00:00.000Z");
const ok: ReplyGateInput = {
  connectionStatus: "connected",
  agentEnabled: true,
  allowlist: [],
  contactPhone: "5511999990000",
  pausedUntil: null,
  optedOut: false,
  lastInboundAt: new Date(now.getTime() - 60_000),
  repliesToday: 0,
  dailyLimit: 4,
  now,
};

describe("getSkipReason", () => {
  test("libera quando nada bloqueia", () => {
    expect(getSkipReason(ok)).toBeNull();
  });

  test.each([
    ["connection_not_connected", { connectionStatus: "needs_reconnect" }],
    ["agent_disabled", { agentEnabled: false }],
    ["not_in_allowlist", { allowlist: ["5511888880000"] }],
    ["paused", { pausedUntil: new Date(now.getTime() + 1) }],
    ["opted_out", { optedOut: true }],
    ["outside_window", { lastInboundAt: null }],
    ["daily_limit", { repliesToday: 4 }],
  ] as const)("motivo %s", (reason, patch) => {
    expect(getSkipReason({ ...ok, ...patch })).toBe(reason);
  });

  test("allowlist vazia libera todos; com número formatado casa por dígitos", () => {
    expect(getSkipReason({ ...ok, contactPhone: null })).toBeNull();
    expect(getSkipReason({ ...ok, allowlist: ["+55 (11) 99999-0000"] })).toBeNull();
  });

  test("celular BR casa com ou sem o nono dígito (o WhatsApp às vezes entrega sem o 9)", () => {
    expect(
      getSkipReason({ ...ok, allowlist: ["+55 47 99999-0000"], contactPhone: "554799990000" }),
    ).toBeNull();
    expect(
      getSkipReason({ ...ok, allowlist: ["554799990000"], contactPhone: "5547999990000" }),
    ).toBeNull();
    expect(
      getSkipReason({ ...ok, allowlist: ["5547999990000"], contactPhone: "554788880000" }),
    ).toBe("not_in_allowlist");
  });

  test("allowlist não vazia bloqueia contato só com BSUID", () => {
    expect(getSkipReason({ ...ok, allowlist: ["5511999990000"], contactPhone: null })).toBe(
      "not_in_allowlist",
    );
  });

  test("pausa vencida ou exatamente agora não bloqueia", () => {
    expect(getSkipReason({ ...ok, pausedUntil: now })).toBeNull();
  });

  test("segue a ordem do plano quando há vários motivos", () => {
    expect(getSkipReason({ ...ok, agentEnabled: false, optedOut: true })).toBe("agent_disabled");
    expect(getSkipReason({ ...ok, optedOut: true, repliesToday: 9 })).toBe("opted_out");
  });
});

describe("getLeadStageSkipReason", () => {
  test.each([
    ["handed_off", "lead_with_professional"],
    ["in_care", "lead_with_professional"],
    ["closed", "lead_closed"],
    ["new", null],
    ["onboarding", null],
    ["qualifying", null],
  ] as const)("etapa %s", (stage, reason) => {
    expect(getLeadStageSkipReason(stage)).toBe(reason);
  });
});

describe("pauseUntilAfterEcho", () => {
  test("pausa por 12 h", () => {
    expect(ECHO_PAUSE_MS).toBe(12 * 3_600_000);
    expect(pauseUntilAfterEcho(now).toISOString()).toBe("2026-12-03T00:00:00.000Z");
  });
});
