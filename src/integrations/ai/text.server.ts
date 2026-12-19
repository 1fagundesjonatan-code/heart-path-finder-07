import { createAnthropic, type AnthropicLanguageModelOptions } from "@ai-sdk/anthropic";
import type { LanguageModel, SystemModelMessage } from "ai";
import { getAiEnv, getAnthropicEnv, type TextEffort } from "./env.server";
import { VOICE_TEXT_MODEL_ID, type TextModelId } from "./models";

// Único arquivo que importa @ai-sdk/anthropic (ADR 0010).

/** Forma estreita (compatível com o JSON dos provider options do AI SDK) e checada contra o tipo do provider. */
export type TextProviderOptions = {
  anthropic: {
    effort: TextEffort;
    fallbacks: "default";
    cacheControl?: { type: "ephemeral" };
  };
};

export function textModel(id: TextModelId): LanguageModel {
  return createAnthropic({ apiKey: getAnthropicEnv().ANTHROPIC_API_KEY })(id);
}

/** Modelo da ligação de voz: rápido, sem as opções de raciocínio do Opus. */
export function voiceTextModel(): LanguageModel {
  return createAnthropic({ apiKey: getAnthropicEnv().ANTHROPIC_API_KEY })(VOICE_TEXT_MODEL_ID);
}

/**
 * Opções de provider do Claude Opus 5.5. Só o que o modelo aceita: o raciocínio é sempre
 * ligado (nunca `thinking`), sem `temperature`/`topP`/`topK`, sem prefill e sem `toolChoice`
 * forçado (todos dão 400). Profundidade vem só do `effort`; `fallbacks: "default"` deixa a
 * Anthropic reencaminhar recusas no servidor; `cacheControl` de topo cacheia o prefixo da
 * conversa que cresce a cada turno.
 */
export function buildTextProviderOptions(
  effort: TextEffort,
  { cache = true }: { cache?: boolean } = {},
): TextProviderOptions {
  const anthropic = {
    effort,
    fallbacks: "default",
    ...(cache ? { cacheControl: { type: "ephemeral" } } : {}),
  } as const satisfies AnthropicLanguageModelOptions;
  return { anthropic };
}

/** Opções padrão de toda chamada de texto; o effort vem de `AI_TEXT_EFFORT` (padrão `low`). */
export function textProviderOptions(effort?: TextEffort): TextProviderOptions {
  return buildTextProviderOptions(effort ?? getAiEnv().AI_TEXT_EFFORT);
}

/**
 * Instruções com o bloco estável primeiro e um ponto de cache explícito logo depois dele
 * (persona, identidade e piso são iguais entre conversas; o bloco variável, como o roteiro do
 * lead, vem depois e não invalida o prefixo). O cache de topo sozinho não reaproveita o system
 * entre conversas diferentes: medido no spike S1.
 */
export function buildCachedInstructions(stable: string, variable?: string): SystemModelMessage[] {
  const extra = variable?.trim();
  return [
    {
      role: "system",
      content: stable,
      providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } },
    },
    ...(extra ? [{ role: "system" as const, content: extra }] : []),
  ];
}
