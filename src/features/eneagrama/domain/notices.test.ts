import { describe, expect, test } from "vitest";
import { milestoneRatios, noticeForIndex } from "./notices";

describe("noticeForIndex", () => {
  test("marca 1/3 ao chegar na afirmação 55 de 162", () => {
    expect(noticeForIndex(54, 162)?.key).toBe("third");
  });

  test("marca 2/3 ao chegar na afirmação 109 de 162", () => {
    expect(noticeForIndex(108, 162)?.key).toBe("two-thirds");
  });

  test("avisa na última afirmação", () => {
    expect(noticeForIndex(161, 162)?.key).toBe("last");
  });

  test("microlembrete nas afirmações 40, 80 e 120", () => {
    expect(noticeForIndex(39, 162)?.key).toBe("reminder-40");
    expect(noticeForIndex(79, 162)?.key).toBe("reminder-80");
    expect(noticeForIndex(119, 162)?.key).toBe("reminder-120");
  });

  test("sem aviso nas demais posições e fora do intervalo", () => {
    expect(noticeForIndex(0, 162)).toBeNull();
    expect(noticeForIndex(40, 162)).toBeNull();
    expect(noticeForIndex(-1, 162)).toBeNull();
    expect(noticeForIndex(162, 162)).toBeNull();
  });

  test("teste muito curto não gera marcos", () => {
    expect(noticeForIndex(0, 2)).toBeNull();
  });

  test("marcos da barra em 1/3, 2/3 e fim", () => {
    expect(milestoneRatios()).toEqual([1 / 3, 2 / 3, 1]);
  });
});
