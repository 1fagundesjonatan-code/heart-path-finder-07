import { describe, expect, it } from "vitest";
import { questions } from "@/data/enneagram";
import { CONSENT_VERSIONS } from "../consent-versions";
import { ATTEMPT_ID, completeAnswers, validInput } from "../test-fixtures";
import { buildSaveResultArgs } from "./build-save-args";

describe("buildSaveResultArgs", () => {
  it("recalcula notas e tipo principal a partir das respostas", () => {
    const args = buildSaveResultArgs(validInput({ answers: completeAnswers(3, { 4: 5 }) }));
    expect(args.p_primary_type).toBe("4");
    expect(args.p_scores["4"]).toBe(100);
    expect(args.p_scores["1"]).toBe(60);
    expect(Object.keys(args.p_scores).sort()).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
    ]);
  });

  it("empate desfeito pelo menor número de tipo (mesma regra do banco)", () => {
    const args = buildSaveResultArgs(validInput({ answers: completeAnswers(3, { 7: 5, 2: 5 }) }));
    expect(args.p_primary_type).toBe("2");
  });

  it("ignora qualquer nota que o cliente tente mandar", () => {
    const tampered = { ...validInput(), scores: { 1: 100 }, primaryType: "1" } as never;
    const args = buildSaveResultArgs(tampered);
    expect(args.p_primary_type).toBe("4");
  });

  it("o tipo principal é sempre o de maior nota nas notas enviadas", () => {
    const args = buildSaveResultArgs(
      validInput({ answers: completeAnswers(2, { 6: 4, 8: 4, 1: 3 }) }),
    );
    const best = Object.entries(args.p_scores).sort(
      ([ta, a], [tb, b]) => b - a || Number(ta) - Number(tb),
    )[0]?.[0];
    expect(args.p_primary_type).toBe(best);
  });

  it("envia as respostas como pares [id, valor], todas, na ordem do teste", () => {
    const args = buildSaveResultArgs(validInput());
    expect(args.p_answers).toHaveLength(questions.length);
    const ordered = [...questions].sort((a, b) => a.order - b.order);
    expect(args.p_answers[0]).toEqual([ordered[0]!.id, expect.any(Number)]);
    expect(new Set(args.p_answers.map(([id]) => id)).size).toBe(questions.length);
  });

  it("usa a versão do instrumento do código e marca a origem", () => {
    const args = buildSaveResultArgs(validInput());
    expect(args.p_scoring_version).toBe("enneagram-v1");
    expect(args.p_properties).toEqual({ source: "eneagrama_result" });
    expect(args.p_attempt_ref).toBe(ATTEMPT_ID);
  });

  it("normaliza o telefone para +55 e mantém e-mail e nome", () => {
    const args = buildSaveResultArgs(validInput({ phone: "(11) 91234-5678" }));
    expect(args.p_phone).toBe("+5511912345678");
    expect(args.p_email).toBe("ana@example.com");
    expect(args.p_full_name).toBe("Ana");
  });

  it("falha para telefone que não é celular", () => {
    expect(() => buildSaveResultArgs(validInput({ phone: "(21) 3456-7890" }))).toThrow(
      "invalid_phone",
    );
  });

  it("mapeia os consentimentos com versão: terms e privacy juntos, sem whatsapp_messages", () => {
    const { p_consents } = buildSaveResultArgs(
      validInput({
        consents: { terms: true, assessmentStorage: true, aiMemory: true, marketing: false },
      }),
    );
    const byType = Object.fromEntries(p_consents.map((c) => [c.consent_type, c]));
    expect(Object.keys(byType).sort()).toEqual([
      "ai_memory",
      "assessment_storage",
      "marketing",
      "privacy",
      "terms",
    ]);
    expect(byType.terms).toEqual({
      consent_type: "terms",
      document_version: CONSENT_VERSIONS.terms,
      granted: true,
    });
    expect(byType.privacy?.granted).toBe(true);
    expect(byType.assessment_storage?.granted).toBe(true);
    expect(byType.ai_memory?.granted).toBe(true);
    expect(byType.marketing?.granted).toBe(false);
    for (const consent of p_consents)
      expect(consent.document_version.length).toBeLessThanOrEqual(40);
  });

  it("descarta UTM vazia", () => {
    const args = buildSaveResultArgs(validInput({ utm: { utm_source: "ig", utm_medium: "" } }));
    expect(args.p_utm).toEqual({ utm_source: "ig" });
  });

  it("inclui p_ip_hash só quando há hash", () => {
    const hash = "a".repeat(64);
    expect(buildSaveResultArgs(validInput(), undefined, hash).p_ip_hash).toBe(hash);
    expect(buildSaveResultArgs(validInput())).not.toHaveProperty("p_ip_hash");
    expect(buildSaveResultArgs(validInput(), undefined, null)).not.toHaveProperty("p_ip_hash");
  });
});
