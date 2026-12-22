import { describe, expect, test } from "vitest";
import { endRequestSchema } from "./end-request";

describe("endRequestSchema", () => {
  test.each(["user", "time_limit"] as const)("aceita reason %s", (reason) => {
    expect(endRequestSchema.parse({ conversationId: "conv_1", reason })).toEqual({
      conversationId: "conv_1",
      reason,
    });
  });

  test.each([
    [{}],
    [{ conversationId: "conv_1" }],
    [{ reason: "user" }],
    [{ conversationId: "", reason: "user" }],
    [{ conversationId: "x".repeat(201), reason: "user" }],
    [{ conversationId: "conv_1", reason: "hangup" }],
    [{ conversationId: 7, reason: "user" }],
    [null],
  ])("recusa corpo inválido %j", (body) => {
    expect(endRequestSchema.safeParse(body).success).toBe(false);
  });

  test("descarta campos desconhecidos", () => {
    expect(endRequestSchema.parse({ conversationId: "c", reason: "user", extra: "x" })).toEqual({
      conversationId: "c",
      reason: "user",
    });
  });
});
