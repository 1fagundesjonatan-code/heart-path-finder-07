import { z } from "zod";

/** Por que o app encerrou a ligação: a pessoa desligou, ou o app bateu no limite de tempo. */
export const END_REASONS = ["user", "time_limit"] as const;
export type EndReason = (typeof END_REASONS)[number];

/** Corpo de `POST /api/voice/end`. Campos desconhecidos são descartados. */
export const endRequestSchema = z.object({
  conversationId: z.string().min(1).max(200),
  reason: z.enum(END_REASONS),
});
export type EndRequest = z.infer<typeof endRequestSchema>;
