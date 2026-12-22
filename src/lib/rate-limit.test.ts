import { beforeEach, describe, expect, it } from "vitest";
import { isRateLimited, resetRateLimits } from "./rate-limit";

describe("isRateLimited", () => {
  beforeEach(resetRateLimits);

  it("blocks after the limit and releases after the window", () => {
    for (let i = 0; i < 3; i++) expect(isRateLimited("a", 3, 1000, 0)).toBe(false);
    expect(isRateLimited("a", 3, 1000, 10)).toBe(true);
    expect(isRateLimited("a", 3, 1000, 1001)).toBe(false);
  });

  it("counts keys separately", () => {
    expect(isRateLimited("a", 1, 1000, 0)).toBe(false);
    expect(isRateLimited("b", 1, 1000, 0)).toBe(false);
    expect(isRateLimited("a", 1, 1000, 0)).toBe(true);
  });
});
