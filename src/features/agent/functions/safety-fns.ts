import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireRole } from "@/features/auth/functions/require-role";
import type { SupportContact } from "../domain/support-contact";
import { getSupportContact } from "../support-contact.server";

const STAFF = ["admin", "collaborator"] as const;
const DEFAULT_WINDOW_DAYS = 30;
const MAX_WINDOW_DAYS = 92;
const DAY_MS = 24 * 60 * 60 * 1000;

export type SafetyCounterRow = {
  day: string;
  channel: string;
  source: string;
  count: number;
};

const windowSchema = z.object({
  days: z.number().int().min(1).max(MAX_WINDOW_DAYS).default(DEFAULT_WINDOW_DAYS),
});

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Canal "Falar com a equipe" (ou null quando nenhum está configurado). Só leitura de env. */
export const getSupportContactFn = createServerFn({ method: "GET" })
  .middleware([requireRole(STAFF)])
  .handler((): SupportContact | null => getSupportContact());

/** Acionamentos de segurança por dia, canal e origem: só contagens, sem pessoa nem conteúdo. */
export const getSafetySummaryFn = createServerFn({ method: "GET" })
  .middleware([requireRole(STAFF)])
  .inputValidator((data: unknown) => windowSchema.parse(data ?? {}))
  .handler(async ({ data, context }): Promise<SafetyCounterRow[]> => {
    const to = new Date();
    const from = new Date(to.getTime() - (data.days - 1) * DAY_MS);
    const { data: rows, error } = await context.supabase.rpc("admin_ai_safety_summary", {
      p_from: isoDay(from),
      p_to: isoDay(to),
    });
    if (error) {
      console.error("getSafetySummary: falha", { code: error.code });
      throw new Error("Não foi possível carregar os acionamentos de segurança.", { cause: error });
    }
    return rows;
  });
