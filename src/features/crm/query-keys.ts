export const LEADS_KEY = ["admin", "crm", "leads"] as const;
export const leadKey = (id: string) => [...LEADS_KEY, id] as const;
