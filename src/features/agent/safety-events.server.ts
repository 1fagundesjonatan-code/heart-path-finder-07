import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import type { Database } from "@/integrations/supabase/types";

export type SafetyChannel = "playground" | "whatsapp" | "app" | "guide";
export type SafetySource = "user_text" | "model_reply";

/**
 * Conta um acionamento de segurança por dia, canal e origem. Anônimo de propósito: a RPC não
 * recebe usuário, contato, conversa nem conteúdo. A falha é logada e não derruba a resposta de
 * segurança ao usuário (mesma regra do `recordUsage`).
 */
export async function recordSafetyTrigger(
  channel: SafetyChannel,
  source: SafetySource,
): Promise<void> {
  const { error } = await createServiceRoleClient().rpc("record_safety_trigger", {
    p_channel: channel,
    p_source: source,
  });
  if (error) console.error("safety: falha ao contar acionamento", { code: error.code, channel });
}

/** Marca a conversa do chat do admin (modo pós-crise). Devolve true só na primeira marca. */
export async function markConversationSafety(
  supabase: SupabaseClient<Database>,
  conversationId: string,
): Promise<boolean> {
  const { data, error } = await supabase.rpc("mark_conversation_safety", {
    p_conversation_id: conversationId,
  });
  if (error) {
    console.error("safety: falha ao marcar a conversa", { code: error.code });
    return false;
  }
  return data === true;
}

/** Marca a conversa do WhatsApp (service role). Só preenche quando ainda estava nula. */
export async function markWhatsappConversationSafety(
  admin: SupabaseClient<Database>,
  conversationId: string,
): Promise<void> {
  const { error } = await admin
    .from("whatsapp_conversations")
    .update({ safety_flagged_at: new Date().toISOString() })
    .eq("id", conversationId)
    .is("safety_flagged_at", null);
  if (error) console.error("safety: falha ao marcar conversa do WhatsApp", { code: error.code });
}
