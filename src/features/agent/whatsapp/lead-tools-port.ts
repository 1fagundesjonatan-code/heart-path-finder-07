import type { ToolSet } from "ai";
import type { LeadStage } from "@/shared/lead-stage";

/** Porta que a feature `agent` conhece; a implementação vive em `crm` e entra pela raiz de composição. */
export type LeadToolsContext = {
  conversationId: string;
  lead: { id: string; stage: LeadStage };
};

export type LeadToolsBundle = { tools: ToolSet; instructions: string };

export type LeadToolsFactory = (ctx: LeadToolsContext) => Promise<LeadToolsBundle>;
