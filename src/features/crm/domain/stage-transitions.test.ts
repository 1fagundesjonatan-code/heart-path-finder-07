import { describe, expect, it } from "vitest";
import { canAgentMove, staffMoveError } from "@/features/crm/domain/stage-transitions";

describe("canAgentMove", () => {
  it("allows the forward steps and closing", () => {
    expect(canAgentMove("new", "onboarding")).toBe(true);
    expect(canAgentMove("onboarding", "qualifying")).toBe(true);
    expect(canAgentMove("qualifying", "closed")).toBe(true);
    expect(canAgentMove("new", "closed")).toBe(true);
  });

  it("refuses skips, hand off and moves out of or within closed", () => {
    expect(canAgentMove("new", "qualifying")).toBe(false);
    expect(canAgentMove("qualifying", "handed_off")).toBe(false);
    expect(canAgentMove("closed", "closed")).toBe(false);
    expect(canAgentMove("closed", "new")).toBe(false);
  });
});

describe("staffMoveError", () => {
  it("refuses the same stage", () => {
    expect(staffMoveError("new", "new", { hasProfessional: false })).toBe("same_stage");
  });

  it("requires a professional for handed_off and in_care", () => {
    expect(staffMoveError("qualifying", "in_care", { hasProfessional: false })).toBe(
      "needs_professional",
    );
    expect(staffMoveError("qualifying", "handed_off", { hasProfessional: false })).toBe(
      "needs_professional",
    );
    expect(staffMoveError("qualifying", "in_care", { hasProfessional: true })).toBeNull();
  });

  it("allows other moves without a professional", () => {
    expect(staffMoveError("new", "closed", { hasProfessional: false })).toBeNull();
  });
});
