import type { LeadRow } from "../schemas";
import {
  consentLabel,
  formatDateTime,
  leadCampaignLabel,
  leadOriginLabel,
  STAGE_LABELS,
} from "./labels";

/** Excel em pt-BR separa colunas por ponto e vírgula. */
const SEPARATOR = ";";
const PHONE_LIKE = /^[+-]?\d[\d\s().-]*$/;
const FORMULA_START = /^[=+\-@\t\r]/;

/** Neutraliza injeção de fórmula em planilhas, preservando telefones como "+5511...". */
export function csvCell(value: string | null): string {
  let text = value ?? "";
  if (FORMULA_START.test(text) && !PHONE_LIKE.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const HEADER = [
  "Nome",
  "E-mail",
  "Telefone",
  "Origem",
  "Campanha",
  "UTM source",
  "UTM medium",
  "UTM campaign",
  "Marketing",
  "Estágio",
  "Criado em",
];

export function leadsToCsv(leads: readonly LeadRow[]): string {
  const lines = leads.map((lead) =>
    [
      lead.full_name,
      lead.email,
      lead.phone,
      leadOriginLabel(lead),
      leadCampaignLabel(lead),
      lead.first_touch.source,
      lead.first_touch.medium,
      lead.first_touch.campaign,
      consentLabel(lead.marketing_consent, lead.marketing_consent_pending),
      STAGE_LABELS[lead.stage],
      formatDateTime(lead.created_at),
    ]
      .map(csvCell)
      .join(SEPARATOR),
  );
  return [HEADER.map(csvCell).join(SEPARATOR), ...lines].join("\r\n");
}
