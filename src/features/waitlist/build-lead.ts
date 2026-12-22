import { normalizeBrPhone } from "@/lib/phone";
import { WAITLIST_CONSENT_VERSION, type WaitlistInput } from "./schemas";

export function buildCaptureLeadArgs(input: WaitlistInput) {
  const phone = normalizeBrPhone(input.phone);
  if (!phone) throw new Error("invalid_phone");
  const utm = Object.fromEntries(Object.entries(input.utm).filter(([, value]) => value));
  return {
    p_email: input.email,
    p_full_name: input.fullName,
    p_phone: phone,
    p_landing_slug: undefined, // shortcut: sem landing_pages cadastrada ainda; a atribuição vem só das UTMs.
    p_utm: utm,
    p_consents: [
      { consent_type: "privacy", document_version: WAITLIST_CONSENT_VERSION, granted: true },
      {
        consent_type: "marketing",
        document_version: WAITLIST_CONSENT_VERSION,
        granted: input.marketingConsent,
      },
    ],
    p_properties: { source: "waitlist" },
  };
}
