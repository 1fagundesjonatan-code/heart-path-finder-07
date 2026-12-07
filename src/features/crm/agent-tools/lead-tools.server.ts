import type { SupabaseClient } from "@supabase/supabase-js";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { LeadToolsContext, LeadToolsFactory } from "@/features/agent/whatsapp/lead-tools-port";
import type { Database } from "@/integrations/supabase/types";
import type { ClosedReason, LeadStage } from "@/shared/lead-stage";
import { buildLeadFlowBlock } from "../domain/lead-flow-instructions";
import { rankProfessionals, type ProfessionalCandidate } from "../domain/rank-professionals";
import { canAgentMove } from "../domain/stage-transitions";

type Admin = SupabaseClient<Database>;

export type ProfessionalNotifier = {
  /** Lança em falha. */
  notifyNewLead(input: {
    leadId: string;
    professionalId: string;
    phone: string;
    leadName: string | null;
  }): Promise<void>;
};

export type LeadToolsDeps = { admin: Admin; notifier: ProfessionalNotifier | null };

export type ToolFailure =
  | "transition_not_allowed"
  | "stale_stage"
  | "no_professional_available"
  | "professional_not_eligible";
type ToolResult = { ok: true } | { ok: false; reason: ToolFailure };

const SUMMARY_MAX = 2000;
const summarySchema = z.string().trim().max(SUMMARY_MAX);
const AGENT_CLOSE_REASONS = ["served", "not_interested", "no_response", "out_of_profile"] as const;

function fail(scope: string, error: { code?: string }): never {
  console.error(`lead tools: ${scope} falhou`, { code: error.code });
  throw new Error(`Falha nas ferramentas de lead (${scope})`, { cause: error });
}

async function loadSpecialties(admin: Admin) {
  const { data, error } = await admin
    .from("specialties")
    .select("slug, label")
    .eq("active", true)
    .order("label");
  if (error) fail("listar especialidades", error);
  return data;
}

export function createLeadToolsFactory({ admin, notifier }: LeadToolsDeps): LeadToolsFactory {
  return async (ctx: LeadToolsContext) => {
    const specialties = await loadSpecialties(admin);
    const slugs = specialties.map((s) => s.slug);
    // as chamadas de um mesmo turno encadeiam (new -> onboarding -> qualifying): acompanha a etapa
    let stage: LeadStage = ctx.lead.stage;
    const leadId = ctx.lead.id;

    async function changeStage(
      to: LeadStage,
      extra: {
        professionalId?: string;
        closedReason?: ClosedReason;
        summary?: string;
        specialty?: string;
      } = {},
    ): Promise<ToolResult> {
      const { data, error } = await admin.rpc("crm_change_stage", {
        p_lead_id: leadId,
        p_expected_from: stage,
        p_to: to,
        p_actor: "agent",
        // a função aceita null (ator agente não tem usuário), mas o tipo gerado não
        p_actor_user_id: null as unknown as string,
        p_note: "agent",
        p_professional_id: extra.professionalId,
        p_closed_reason: extra.closedReason,
        p_summary: extra.summary || undefined,
        p_specialty: extra.specialty,
      });
      if (error) fail("mudar etapa", error);
      if (!data) return { ok: false, reason: "stale_stage" };
      stage = to;
      return { ok: true };
    }

    async function flagNoProfessional(): Promise<void> {
      const { error } = await admin.rpc("crm_set_attention", {
        p_lead_id: leadId,
        p_reason: "no_professional_available",
      });
      if (error) fail("marcar atenção", error);
    }

    async function candidatesFor(specialty: string): Promise<ProfessionalCandidate[]> {
      const { data, error } = await admin.rpc("crm_professional_candidates", {
        p_specialty: specialty,
      });
      if (error) fail("buscar candidatos", error);
      const candidates = data.map((row) => ({
        userId: row.user_id,
        fullName: row.full_name,
        bio: row.bio,
        specialtySlugs: row.specialty_slugs,
        whatsappPhone: row.whatsapp_phone,
        weeklyLeadCapacity: row.weekly_lead_capacity,
        recentHandoffs: row.recent_handoffs,
        slotCount: row.slot_count,
      }));
      return rankProfessionals(candidates, specialty);
    }

    async function leadName(): Promise<string | null> {
      const { data, error } = await admin
        .from("crm_leads")
        .select("whatsapp_contacts(display_name)")
        .eq("id", leadId)
        .maybeSingle();
      if (error) {
        console.error("lead tools: nome do lead indisponível", { code: error.code });
        return null;
      }
      return data?.whatsapp_contacts?.display_name ?? null;
    }

    const tools: ToolSet = {
      setLeadStage: tool({
        description:
          "Avança o lead de etapa: new para onboarding, onboarding para qualifying. Guarde em summary um resumo curto do que a pessoa busca.",
        inputSchema: z.object({
          stage: z.enum(["onboarding", "qualifying"]),
          summary: summarySchema.optional(),
        }),
        execute: async (input): Promise<ToolResult> => {
          if (!canAgentMove(stage, input.stage)) {
            return { ok: false, reason: "transition_not_allowed" };
          }
          return changeStage(input.stage, { summary: input.summary });
        },
      }),
      closeLead: tool({
        description:
          "Encerra o lead com um motivo: served, not_interested, no_response ou out_of_profile.",
        inputSchema: z.object({
          reason: z.enum(AGENT_CLOSE_REASONS),
          summary: summarySchema.optional(),
        }),
        execute: async (input): Promise<ToolResult> => {
          if (!canAgentMove(stage, "closed"))
            return { ok: false, reason: "transition_not_allowed" };
          return changeStage("closed", { closedReason: input.reason, summary: input.summary });
        },
      }),
    };

    if (slugs.length > 0) {
      const specialtySchema = z.enum(slugs as [string, ...string[]]);
      tools.findAvailableProfessionals = tool({
        description:
          "Busca profissionais disponíveis para a especialidade. Devolve lista vazia quando ninguém pode atender agora.",
        inputSchema: z.object({ specialty: specialtySchema }),
        execute: async ({ specialty }) => {
          const ranked = notifier ? await candidatesFor(specialty) : [];
          // sem ninguém para encaminhar o card ganha destaque (RPC idempotente)
          if (ranked.length === 0 && stage === "qualifying") await flagNoProfessional();
          return {
            professionals: ranked.map((c) => ({
              id: c.userId,
              name: c.fullName,
              specialties: c.specialtySlugs,
              bio: c.bio,
            })),
          };
        },
      });
      tools.handOffToProfessional = tool({
        description:
          "Encaminha o lead a um profissional devolvido por findAvailableProfessionals. Só vale na etapa qualifying.",
        inputSchema: z.object({
          professionalId: z.string().uuid(),
          specialty: specialtySchema,
          summary: summarySchema.min(1),
        }),
        execute: async (input): Promise<ToolResult> => {
          if (stage !== "qualifying") return { ok: false, reason: "transition_not_allowed" };
          if (!notifier) {
            await flagNoProfessional();
            return { ok: false, reason: "no_professional_available" };
          }
          const ranked = await candidatesFor(input.specialty);
          if (ranked.length === 0) {
            await flagNoProfessional();
            return { ok: false, reason: "no_professional_available" };
          }
          const chosen = ranked.find((c) => c.userId === input.professionalId);
          if (!chosen?.whatsappPhone) return { ok: false, reason: "professional_not_eligible" };

          const moved = await changeStage("handed_off", {
            professionalId: chosen.userId,
            summary: input.summary,
            specialty: input.specialty,
          });
          if (!moved.ok) return moved;

          try {
            await notifier.notifyNewLead({
              leadId,
              professionalId: chosen.userId,
              phone: chosen.whatsappPhone,
              leadName: await leadName(),
            });
          } catch (error) {
            console.error("lead tools: aviso ao profissional falhou", {
              name: error instanceof Error ? error.name : "unknown",
            });
            await flagNoProfessional();
          }
          return { ok: true };
        },
      });
    }

    return { tools, instructions: buildLeadFlowBlock({ stage: ctx.lead.stage, specialties }) };
  };
}
