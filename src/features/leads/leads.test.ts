import { describe, expect, it } from "vitest";
import { telUrl, whatsappUrl } from "./domain/contact-links";
import { csvCell, leadsToCsv } from "./domain/csv";
import { leadOriginLabel } from "./domain/labels";
import { sanitizeSearch, toLeadRow } from "./domain/lead-mapper";
import {
  listLeadsInputSchema,
  rawLeadSchema,
  updateLeadStageInputSchema,
  type RawLead,
} from "./schemas";

const raw: RawLead = {
  id: 7,
  user_id: null,
  full_name: "Maria Souza",
  email: "maria@exemplo.com",
  phone: "+5511912345678",
  stage: "lead_captured",
  created_at: "2026-11-30T12:00:00Z",
  last_interaction_at: null,
  first_utm_source: "instagram",
  first_utm_medium: null,
  first_utm_campaign: "lancamento",
  first_utm_content: null,
  first_utm_term: null,
  last_utm_source: null,
  last_utm_medium: null,
  last_utm_campaign: null,
  last_utm_content: null,
  last_utm_term: null,
  first_channel: { name: "Instagram" },
  first_campaign: null,
  events: [{ properties: { source: "waitlist" } }],
  consents: [{ granted: true, verified_at: "2026-11-30T12:05:00Z" }],
};

describe("listLeadsInputSchema", () => {
  it("aplica padrões e rejeita estágio, origem, cursor e busca inválidos", () => {
    expect(listLeadsInputSchema.parse({})).toEqual({ stage: "leads", origin: "all" });
    expect(listLeadsInputSchema.safeParse({ stage: "nope" }).success).toBe(false);
    expect(listLeadsInputSchema.safeParse({ origin: "ads" }).success).toBe(false);
    expect(listLeadsInputSchema.safeParse({ after: 0 }).success).toBe(false);
    expect(listLeadsInputSchema.safeParse({ search: "a".repeat(101) }).success).toBe(false);
  });
});

describe("updateLeadStageInputSchema", () => {
  it("aceita só estágios editáveis à mão", () => {
    expect(updateLeadStageInputSchema.safeParse({ id: 1, stage: "lead_qualified" }).success).toBe(
      true,
    );
    expect(updateLeadStageInputSchema.safeParse({ id: 1, stage: "churned" }).success).toBe(false);
    expect(updateLeadStageInputSchema.safeParse({ id: -1, stage: "lead_captured" }).success).toBe(
      false,
    );
  });
});

describe("toLeadRow", () => {
  it("achata embeds: origem da captura, consentimento e conta", () => {
    expect(rawLeadSchema.safeParse(raw).success).toBe(true);
    const row = toLeadRow(raw);
    expect(row.capture_source).toBe("waitlist");
    expect(row.marketing_consent).toBe(true);
    expect(row.has_account).toBe(false);
    expect(row.first_channel).toBe("Instagram");
    expect(row.first_touch.campaign).toBe("lancamento");
  });

  it("trata ausência de evento e de consentimento", () => {
    const row = toLeadRow({ ...raw, user_id: "u1", events: [], consents: [] });
    expect(row.capture_source).toBeNull();
    expect(row.marketing_consent).toBeNull();
    expect(row.has_account).toBe(true);
  });

  it("consentimento de marketing pendente de verificação não conta como resposta", () => {
    const row = toLeadRow({ ...raw, consents: [{ granted: true, verified_at: null }] });
    expect(row.marketing_consent).toBeNull();
    expect(row.marketing_consent_pending).toBe(true);
    expect(toLeadRow(raw).marketing_consent_pending).toBe(false);
    expect(toLeadRow({ ...raw, consents: [] }).marketing_consent_pending).toBe(false);
  });

  it("ignora source que não é texto", () => {
    expect(
      toLeadRow({ ...raw, events: [{ properties: { source: 3 } }] }).capture_source,
    ).toBeNull();
  });
});

describe("leadOriginLabel", () => {
  it("prioriza lista de espera, depois UTM, depois canal, depois sem origem", () => {
    expect(leadOriginLabel(toLeadRow(raw))).toBe("Lista de espera");
    expect(leadOriginLabel(toLeadRow({ ...raw, events: [] }))).toBe("instagram");
    expect(leadOriginLabel(toLeadRow({ ...raw, events: [], first_utm_source: null }))).toBe(
      "Instagram",
    );
    expect(
      leadOriginLabel(
        toLeadRow({ ...raw, events: [], first_utm_source: null, first_channel: null }),
      ),
    ).toBe("Sem origem");
  });
});

describe("sanitizeSearch", () => {
  it("remove caracteres que quebram o filtro or() e curingas", () => {
    expect(sanitizeSearch("a,b)(c%d_e*")).toBe("a b c d e");
    expect(sanitizeSearch("   ")).toBe("");
  });
});

describe("links de contato", () => {
  it("monta wa.me com DDI, aceitando número nacional e internacional", () => {
    expect(whatsappUrl("+5511912345678")).toBe("https://wa.me/5511912345678");
    expect(whatsappUrl("(11) 91234-5678")).toBe("https://wa.me/5511912345678");
    expect(whatsappUrl("123")).toBeNull();
    expect(whatsappUrl(null)).toBeNull();
  });

  it("monta tel: e recusa número curto", () => {
    expect(telUrl("+55 (11) 91234-5678")).toBe("tel:+5511912345678");
    expect(telUrl("12")).toBeNull();
    expect(telUrl(null)).toBeNull();
  });
});

describe("csv", () => {
  it("escapa aspas, separador e quebra de linha", () => {
    expect(csvCell('a;"b"')).toBe('"a;""b"""');
    expect(csvCell("linha\nnova")).toBe('"linha\nnova"');
    expect(csvCell(null)).toBe("");
  });

  it("neutraliza fórmulas mas preserva telefones", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("@cmd")).toBe("'@cmd");
    expect(csvCell("-1+1")).toBe("'-1+1");
    expect(csvCell("+5511912345678")).toBe("+5511912345678");
  });

  it("gera cabeçalho e uma linha por lead", () => {
    const lines = leadsToCsv([toLeadRow(raw)]).split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(
      "Nome;E-mail;Telefone;Origem;Campanha;UTM source;UTM medium;UTM campaign;Marketing;Estágio;Criado em",
    );
    expect(lines[1]).toContain(
      "Maria Souza;maria@exemplo.com;+5511912345678;Lista de espera;lancamento",
    );
    expect(lines[1]).toContain(";Sim;Lead captado;");
    expect(leadsToCsv([]).split("\r\n")).toHaveLength(1);
  });
});
