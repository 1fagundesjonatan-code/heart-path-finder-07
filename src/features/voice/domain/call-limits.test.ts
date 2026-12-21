import { describe, expect, test } from "vitest";
import {
  callTimeStatus,
  farewellFor,
  MAX_CALL_MS,
  timeNoticeBlock,
  WARN_AT_MS,
} from "./call-limits";

describe("duração máxima da ligação", () => {
  test("o teto é de 30 minutos e o aviso, aos 27", () => {
    expect(MAX_CALL_MS).toBe(1_800_000);
    expect(WARN_AT_MS).toBe(1_620_000);
  });

  test.each([
    [0, "normal"],
    [WARN_AT_MS - 1, "normal"],
    [WARN_AT_MS, "warn"],
    [MAX_CALL_MS - 1, "warn"],
    [MAX_CALL_MS, "over"],
    [MAX_CALL_MS * 2, "over"],
  ] as const)("depois de %i ms está %s", (elapsed, status) => {
    expect(callTimeStatus(elapsed)).toBe(status);
  });

  test("a despedida chama a pessoa pelo nome", () => {
    expect(farewellFor({ key: "5511999990000", firstName: "Ana" })).toMatch(/^Ana, /);
  });

  test("o aviso ao modelo existe só quando há o que avisar", () => {
    expect(timeNoticeBlock(null)).toBe("");
    expect(timeNoticeBlock("warn_now")).toContain("3 minutos");
    expect(timeNoticeBlock("already_warned")).toContain("Não repita");
  });
});
