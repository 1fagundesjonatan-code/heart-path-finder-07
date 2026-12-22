import { z } from "zod";

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

export const utmSchema = z
  .object({
    utm_source: z.string().trim().max(200).optional(),
    utm_medium: z.string().trim().max(200).optional(),
    utm_campaign: z.string().trim().max(200).optional(),
    utm_content: z.string().trim().max(200).optional(),
    utm_term: z.string().trim().max(200).optional(),
  })
  .strict();
export type Utm = z.infer<typeof utmSchema>;

/** Lê as UTMs da URL atual (só no navegador). Valores vazios ficam de fora. */
export function readUtm(search: string = window.location.search): Utm {
  const params = new URLSearchParams(search);
  const utm: Utm = {};
  for (const key of UTM_KEYS) {
    const value = params.get(key)?.trim().slice(0, 200);
    if (value) utm[key] = value;
  }
  return utm;
}

/** Remove chaves sem valor antes de mandar ao banco. */
export function compactUtm(utm: Utm): Record<string, string> {
  return Object.fromEntries(Object.entries(utm).filter(([, value]) => value)) as Record<
    string,
    string
  >;
}
