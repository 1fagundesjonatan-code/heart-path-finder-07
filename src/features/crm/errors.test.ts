import { describe, expect, test } from "vitest";
import { MOVE_ERROR_MESSAGES, mapMoveLeadError } from "./errors";

describe("mapMoveLeadError", () => {
  test.each([
    ["22023", MOVE_ERROR_MESSAGES.needsProfessional],
    ["40001", MOVE_ERROR_MESSAGES.staleStage],
    ["P0002", MOVE_ERROR_MESSAGES.notFound],
    ["42501", MOVE_ERROR_MESSAGES.forbidden],
    ["XX000", MOVE_ERROR_MESSAGES.generic],
  ])("código %s", (code, message) => {
    expect(mapMoveLeadError({ code })).toBe(message);
  });

  test("sem código cai no genérico", () => {
    expect(mapMoveLeadError({})).toBe(MOVE_ERROR_MESSAGES.generic);
  });
});
