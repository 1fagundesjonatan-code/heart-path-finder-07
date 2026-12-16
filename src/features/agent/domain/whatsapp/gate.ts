import type { LeadStage } from "@/shared/lead-stage";
import { isWithinServiceWindow } from "./window";

export type SkipReason =
  | "connection_not_connected"
  | "agent_disabled"
  | "not_in_allowlist"
  | "paused"
  | "opted_out"
  | "outside_window"
  | "daily_limit"
  | "lead_with_professional"
  | "lead_closed";

export type ReplyGateInput = {
  connectionStatus: string;
  agentEnabled: boolean;
  /** Dígitos do telefone. Vazia libera todos. */
  allowlist: readonly string[];
  contactPhone: string | null;
  pausedUntil: Date | null;
  optedOut: boolean;
  lastInboundAt: Date | string | null;
  repliesToday: number;
  dailyLimit: number;
  now: Date;
};

const digits = (value: string) => value.replace(/\D/g, "");

/** Celular BR (55 + DDD + 9 + 8 dígitos) sem o nono dígito: o WhatsApp entrega o wa_id dos dois jeitos. */
const comparablePhone = (value: string) => {
  const d = digits(value);
  return d.length === 13 && d.startsWith("55") && d[4] === "9" ? d.slice(0, 4) + d.slice(5) : d;
};

/** Primeiro motivo para o agente não responder, na ordem do plano, ou null se pode responder. */
export function getSkipReason(input: ReplyGateInput): SkipReason | null {
  if (input.connectionStatus !== "connected") return "connection_not_connected";
  if (!input.agentEnabled) return "agent_disabled";

  if (input.allowlist.length > 0) {
    const phone = input.contactPhone ? comparablePhone(input.contactPhone) : "";
    if (!phone || !input.allowlist.some((entry) => comparablePhone(entry) === phone)) {
      return "not_in_allowlist";
    }
  }
  if (input.pausedUntil && input.pausedUntil.getTime() > input.now.getTime()) return "paused";
  if (input.optedOut) return "opted_out";
  if (!isWithinServiceWindow(input.lastInboundAt, input.now)) return "outside_window";
  if (input.repliesToday >= input.dailyLimit) return "daily_limit";
  return null;
}

/** Etapas em que o agente se cala: o profissional (ou ninguém) conduz a conversa. */
export function getLeadStageSkipReason(
  stage: LeadStage,
): "lead_with_professional" | "lead_closed" | null {
  if (stage === "handed_off" || stage === "in_care") return "lead_with_professional";
  if (stage === "closed") return "lead_closed";
  return null;
}

export const ECHO_PAUSE_MS = 12 * 60 * 60 * 1000;

/** Pausa depois que o Mentor IA não conseguiu responder e a conversa passou para a equipe. */
export const AI_HANDOFF_PAUSE_MS = 24 * 60 * 60 * 1000;

export function pauseUntilAfterAiHandoff(now: Date): Date {
  return new Date(now.getTime() + AI_HANDOFF_PAUSE_MS);
}

export function pauseUntilAfterEcho(now: Date): Date {
  return new Date(now.getTime() + ECHO_PAUSE_MS);
}
