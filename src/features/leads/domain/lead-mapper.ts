import type { LeadRow, RawLead } from "../schemas";

function captureSource(raw: RawLead): string | null {
  const source = raw.events[0]?.properties.source;
  return typeof source === "string" ? source : null;
}

export function toLeadRow(raw: RawLead): LeadRow {
  const latestMarketing = raw.consents[0];
  return {
    id: raw.id,
    full_name: raw.full_name,
    email: raw.email,
    phone: raw.phone,
    stage: raw.stage,
    has_account: raw.user_id !== null,
    created_at: raw.created_at,
    last_interaction_at: raw.last_interaction_at,
    capture_source: captureSource(raw),
    marketing_consent: latestMarketing?.verified_at ? latestMarketing.granted : null,
    marketing_consent_pending:
      latestMarketing !== undefined && latestMarketing.verified_at === null,
    first_channel: raw.first_channel?.name ?? null,
    first_campaign: raw.first_campaign?.name ?? null,
    first_touch: {
      source: raw.first_utm_source,
      medium: raw.first_utm_medium,
      campaign: raw.first_utm_campaign,
      content: raw.first_utm_content,
      term: raw.first_utm_term,
    },
    last_touch: {
      source: raw.last_utm_source,
      medium: raw.last_utm_medium,
      campaign: raw.last_utm_campaign,
      content: raw.last_utm_content,
      term: raw.last_utm_term,
    },
  };
}

/** Remove os caracteres que quebram a sintaxe de `or()` do PostgREST e os curingas do ILIKE. */
export function sanitizeSearch(raw: string): string {
  return raw
    .replace(/[,()%*_\\"]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
