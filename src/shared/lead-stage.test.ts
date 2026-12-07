import { describe, expect, it } from "vitest";
import { AGENT_SILENCED_STAGES, LEAD_STAGES } from "@/shared/lead-stage";

describe("lead stages", () => {
  it("silences the agent after hand off, in care and closed", () => {
    expect(AGENT_SILENCED_STAGES).toEqual(["handed_off", "in_care", "closed"]);
    for (const stage of AGENT_SILENCED_STAGES) expect(LEAD_STAGES).toContain(stage);
  });
});
