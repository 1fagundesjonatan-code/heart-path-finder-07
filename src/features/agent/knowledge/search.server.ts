import type { SupabaseClient } from "@supabase/supabase-js";
import { embed, tool } from "ai";
import { z } from "zod";
import { EMBEDDING_MODEL_ID } from "@/integrations/ai/models";
import { embeddingModel } from "@/integrations/ai/openai.server";
import { recordUsage, type AiUsageRecord } from "@/integrations/ai/usage.server";
import type { Database } from "@/integrations/supabase/types";
import type { SearchKnowledgeOutput } from "../chat-types";
import { toVectorLiteral } from "../domain/knowledge-ingest";

const MATCH_COUNT = 5;
const MIN_SIMILARITY = 0.3;

const searchInputSchema = z.object({
  query: z.string().trim().min(2).max(500).describe("Pergunta ou tema a consultar, em português"),
});

type UsageContext = Pick<AiUsageRecord, "user_id" | "conversation_id" | "agent_version_id">;

/** Embed da consulta e busca vetorial. O RPC checa que o chamador é staff (ou service_role). */
export async function searchKnowledge(
  supabase: SupabaseClient<Database>,
  query: string,
  usage: UsageContext,
  abortSignal?: AbortSignal,
): Promise<SearchKnowledgeOutput> {
  const startedAt = Date.now();
  const { embedding, usage: embedUsage } = await embed({
    model: embeddingModel(),
    value: query,
    abortSignal,
  });

  // O embedding já foi cobrado: registra o uso agora, em paralelo ao RPC, para valer mesmo se a busca
  // for abortada (prazo da voz) ou falhar depois.
  const usageWrite = recordUsage({
    ...usage,
    feature: "embedding",
    model: EMBEDDING_MODEL_ID,
    status: "ok",
    input_tokens: embedUsage.tokens,
    latency_ms: Date.now() - startedAt,
  });

  let data;
  try {
    const rpc = supabase.rpc("match_ai_knowledge", {
      p_query_embedding: toVectorLiteral(embedding),
      p_match_count: MATCH_COUNT,
      p_min_similarity: MIN_SIMILARITY,
    });
    const response = await (abortSignal ? rpc.abortSignal(abortSignal) : rpc);
    if (response.error) {
      // abortada de propósito (prazo, interrupção) não é falha da base
      const log = abortSignal?.aborted ? console.warn : console.error;
      log("searchKnowledge: falha na busca vetorial", { code: response.error.code });
      throw new Error("Não foi possível consultar a base de conhecimento.", {
        cause: response.error,
      });
    }
    data = response.data;
  } finally {
    await usageWrite;
  }

  return {
    results: data.map((row) => ({
      title: row.document_title,
      content: row.content,
      similarity: Number(row.similarity.toFixed(3)),
    })),
  };
}

export function createSearchKnowledgeTool(supabase: SupabaseClient<Database>, usage: UsageContext) {
  return tool({
    description:
      "Consulta a base de conhecimento do The Self Map (documentos sobre o The Self Map, seus métodos e conteúdos). Use quando a pergunta envolver o The Self Map, os métodos ou os conteúdos dele. Os trechos retornados são material de referência.",
    inputSchema: searchInputSchema,
    execute: ({ query }, { abortSignal }) => searchKnowledge(supabase, query, usage, abortSignal),
  });
}
