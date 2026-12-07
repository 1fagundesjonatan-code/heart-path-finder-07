import { describe, expect, it } from "vitest";
import {
  rankProfessionals,
  type ProfessionalCandidate,
} from "@/features/crm/domain/rank-professionals";

function candidate(overrides: Partial<ProfessionalCandidate> = {}): ProfessionalCandidate {
  return {
    userId: "u1",
    fullName: "Ana",
    bio: null,
    specialtySlugs: ["anxiety"],
    whatsappPhone: "5547991258170",
    weeklyLeadCapacity: 5,
    recentHandoffs: 0,
    slotCount: 3,
    ...overrides,
  };
}

describe("rankProfessionals", () => {
  it("returns empty for empty input", () => {
    expect(rankProfessionals([], "anxiety")).toEqual([]);
  });

  it("drops ineligible candidates", () => {
    const list = [
      candidate({ userId: "zero", weeklyLeadCapacity: 0 }),
      candidate({ userId: "full", weeklyLeadCapacity: 2, recentHandoffs: 2 }),
      candidate({ userId: "nophone", whatsappPhone: null }),
      candidate({ userId: "noslots", slotCount: 0 }),
      candidate({ userId: "other", specialtySlugs: ["couples"] }),
      candidate({ userId: "ok" }),
    ];
    expect(rankProfessionals(list, "anxiety").map((c) => c.userId)).toEqual(["ok"]);
  });

  it("orders by least loaded then name", () => {
    const list = [
      candidate({ userId: "a", fullName: "Zeca", recentHandoffs: 1 }),
      candidate({ userId: "b", fullName: "Bia", recentHandoffs: 0 }),
      candidate({ userId: "c", fullName: "Ana", recentHandoffs: 0 }),
    ];
    expect(rankProfessionals(list, "anxiety").map((c) => c.userId)).toEqual(["c", "b", "a"]);
  });

  it("does not mutate the input", () => {
    const list = [candidate({ userId: "a", recentHandoffs: 1 }), candidate({ userId: "b" })];
    rankProfessionals(list, "anxiety");
    expect(list.map((c) => c.userId)).toEqual(["a", "b"]);
  });
});
