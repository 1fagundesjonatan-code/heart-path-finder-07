import { describe, expect, it } from "vitest";
import { buildCaptureLeadArgs } from "./build-lead";
import { WAITLIST_CONSENT_VERSION } from "./schemas";

const input = {
  fullName: "Ana Souza",
  email: "ana@example.com",
  phone: "(11) 91234-5678",
  privacyConsent: true as const,
  marketingConsent: true,
  website: "",
  startedAt: 1,
  utm: { utm_source: "instagram", utm_medium: "" },
};

describe("buildCaptureLeadArgs", () => {
  it("builds E.164 phone, consents, source and drops empty utm", () => {
    const args = buildCaptureLeadArgs(input);
    expect(args.p_phone).toBe("+5511912345678");
    expect(args.p_utm).toEqual({ utm_source: "instagram" });
    expect(args.p_properties).toEqual({ source: "waitlist" });
    expect(args.p_consents).toEqual([
      { consent_type: "privacy", document_version: WAITLIST_CONSENT_VERSION, granted: true },
      { consent_type: "marketing", document_version: WAITLIST_CONSENT_VERSION, granted: true },
    ]);
  });

  it("records marketing as not granted when unchecked", () => {
    expect(buildCaptureLeadArgs({ ...input, marketingConsent: false }).p_consents[1].granted).toBe(
      false,
    );
  });
});
