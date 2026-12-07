import { describe, expect, test } from "vitest";
import { ATTENTION_REASONS, CLOSED_REASONS, LEAD_STAGES } from "@/shared/lead-stage";
import { ATTENTION_LABELS, CLOSED_REASON_LABELS, STAGE_LABELS } from "./stage-labels";

describe("rótulos do CRM", () => {
  test("há rótulo para cada etapa, motivo de atenção e motivo de encerramento", () => {
    for (const stage of LEAD_STAGES) expect(STAGE_LABELS[stage]).toBeTruthy();
    for (const reason of ATTENTION_REASONS) expect(ATTENTION_LABELS[reason]).toBeTruthy();
    for (const reason of CLOSED_REASONS) expect(CLOSED_REASON_LABELS[reason]).toBeTruthy();
  });

  test("nenhum rótulo usa travessão", () => {
    const all = [
      ...Object.values(STAGE_LABELS),
      ...Object.values(ATTENTION_LABELS),
      ...Object.values(CLOSED_REASON_LABELS),
    ];
    for (const label of all) expect(label).not.toContain("—");
  });
});
