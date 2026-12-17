import type { AgentVersionPrompt } from "../types";
import { buildInstructions, type AgentChannel } from "./build-instructions";
import { buildContextInstructions } from "./context-blocks";
import type { AgentIdentity } from "./identity";
import { resolvePromptContext, type PromptContextInput } from "./prompt-context";

const SEPARATOR_LENGTH = 2;

export type AssemblePromptInput = PromptContextInput & {
  version: AgentVersionPrompt;
  identity: AgentIdentity;
  channel: AgentChannel;
  maxChars: number;
};

export type AssembledPrompt = {
  /** Piso, identidade, persona, guia do tipo, base e canal: igual entre conversas do mesmo tipo (cache). */
  stable: string;
  /** Mapa, memória e modo pós-crise: muda por pessoa e por turno. */
  variable: string;
  /** Depois da regra pós-crise (a base de conhecimento sai do prompt e das ferramentas). */
  knowledgeAvailable: boolean;
};

/** Uma só montagem para o chat e o comparador, para os dois verem exatamente o mesmo prompt. */
export function assemblePrompt(input: AssemblePromptInput): AssembledPrompt {
  const context = resolvePromptContext(input);
  const variable = buildContextInstructions(context.blocks);
  const reserved = variable ? variable.length + SEPARATOR_LENGTH : 0;
  const stable = buildInstructions({
    version: input.version,
    identity: input.identity,
    channel: input.channel,
    enneagramType: context.enneagramType,
    examples: [],
    knowledgeAvailable: context.knowledgeAvailable,
    crisis: false,
    maxChars: input.maxChars - reserved,
  });
  return { stable, variable, knowledgeAvailable: context.knowledgeAvailable };
}
