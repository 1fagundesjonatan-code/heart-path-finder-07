import { describe, expect, test } from "vitest";
import {
  callTimeStatus,
  CRISIS_FAREWELL_CLOSE_DELAY_MS,
  crisisFarewellFor,
  FAREWELL_CLOSE_DELAY_MS,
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

  test("fecha só 20 s depois da despedida, e mais tarde na despedida de crise", () => {
    expect(FAREWELL_CLOSE_DELAY_MS).toBe(20_000);
    expect(CRISIS_FAREWELL_CLOSE_DELAY_MS).toBe(50_000);
  });

  test("a despedida de crise orienta a buscar ajuda (CVV 188) antes de fechar", () => {
    const text = crisisFarewellFor({ key: "5511999990000", firstName: "Ana" });
    expect(text).toContain("188");
    expect(text).toContain("cvv.org.br");
    expect(text).toContain("Ana");
  });

  test("o aviso ao modelo existe só quando há o que avisar", () => {
    expect(timeNoticeBlock(null)).toBe("");
    expect(timeNoticeBlock("warn_now")).toContain("3 minutos");
    expect(timeNoticeBlock("already_warned")).toContain("Não repita");
  });
});
