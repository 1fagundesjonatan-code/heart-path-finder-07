import { loadEnv } from "vite";
import { describe, expect, it } from "vitest";
import { assertAssessmentCardReady, launchBlockers } from "./launch-readiness";

const approved = {
  terms: "2026-12-30.v1",
  privacy: "2026-12-30.v1",
  assessment_storage: "2026-12-30.v1",
};
const ON = { VITE_ASSESSMENT_CARD_ENABLED: "true" };
const KEY = "k".repeat(32);

describe("launchBlockers", () => {
  it("aponta cada versão provisória e o contato em placeholder", () => {
    const blockers = launchBlockers({
      versions: { ...approved, marketing: "provisorio-2026-12-22.v1", ai_memory: " Provisorio-x" },
      supportContact: "o nosso suporte [CONTATO A DEFINIR]",
      ipHashKey: KEY,
    });
    expect(blockers).toHaveLength(3);
  });

  it("não aponta nada com versões aprovadas e contato real", () => {
    expect(
      launchBlockers({
        versions: approved,
        supportContact: "suporte@theselfmap.com.br",
        ipHashKey: KEY,
      }),
    ).toEqual([]);
  });

  it("exige a chave do HMAC do IP com pelo menos 32 caracteres", () => {
    const ready = { versions: approved, supportContact: "suporte@theselfmap.com.br" };
    expect(launchBlockers(ready)).toHaveLength(1);
    expect(launchBlockers({ ...ready, ipHashKey: "k".repeat(31) })).toHaveLength(1);
    expect(launchBlockers({ ...ready, ipHashKey: KEY })).toEqual([]);
  });
});

describe("assertAssessmentCardReady", () => {
  const pending = {
    versions: { terms: "provisorio-1" },
    supportContact: "a definir",
    ipHashKey: KEY,
  };

  it("falha quando o cartão está ligado e há pendência", () => {
    expect(() => assertAssessmentCardReady(ON, pending)).toThrow(/provisória/);
    expect(() => assertAssessmentCardReady(ON, pending)).toThrow(/placeholder/);
  });

  it("passa com o cartão desligado, ausente ou com outro valor", () => {
    expect(() => assertAssessmentCardReady({}, pending)).not.toThrow();
    expect(() =>
      assertAssessmentCardReady({ VITE_ASSESSMENT_CARD_ENABLED: "false" }, pending),
    ).not.toThrow();
  });

  it("passa ligado quando tudo foi aprovado", () => {
    const ready = { versions: approved, supportContact: "suporte@x.com.br" };
    expect(() =>
      assertAssessmentCardReady({ ...ON, ASSESSMENT_IP_HASH_KEY: KEY }, ready),
    ).not.toThrow();
  });

  it("lê a chave do IP do ambiente: ligado sem ela, falha", () => {
    const ready = { versions: approved, supportContact: "suporte@x.com.br" };
    expect(() => assertAssessmentCardReady(ON, ready)).toThrow(/ASSESSMENT_IP_HASH_KEY/);
  });
});

describe("configuração real do repositório", () => {
  it("o cartão só pode estar ligado (.env ou ambiente do CI) com consentimentos e contato finais", () => {
    const env = {
      ...loadEnv("production", process.cwd(), ["VITE_", "ASSESSMENT_"]),
      ...process.env,
    };
    expect(() => assertAssessmentCardReady(env)).not.toThrow();
  });
});
