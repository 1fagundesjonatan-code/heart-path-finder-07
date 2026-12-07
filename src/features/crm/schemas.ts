import { z } from "zod";
import { LEAD_STAGES } from "@/shared/lead-stage";

export const MOVE_NOTE_MAX = 500;

export const leadIdSchema = z.object({ id: z.string().uuid() });

export const moveLeadSchema = z.object({
  id: z.string().uuid(),
  to: z.enum(LEAD_STAGES),
  note: z.string().trim().max(MOVE_NOTE_MAX, `Máximo de ${MOVE_NOTE_MAX} caracteres.`).optional(),
});
export type MoveLeadInput = z.infer<typeof moveLeadSchema>;
