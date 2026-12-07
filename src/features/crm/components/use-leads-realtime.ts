import { useQueryClient } from "@tanstack/react-query";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useRef } from "react";
import { whatsappConversationKey } from "@/features/agent/components/whatsapp/queries";
import { isAuthError } from "@/features/auth/error-codes";
import { createBrowserRealtimeClient } from "@/integrations/supabase/browser-client";
import type { Database } from "@/integrations/supabase/types";
import { getRealtimeCredentialsFn } from "../functions/realtime-fns";
import { LEADS_KEY } from "../query-keys";

const DEBOUNCE_MS = 300;
const TOKEN_RENEW_MARGIN_MS = 60_000;
const MIN_RETRY_MS = 30_000;

type MessageRow = { conversation_id?: string };

/**
 * Escuta crm_leads e whatsapp_messages e invalida as queries do quadro (e da conversa aberta).
 * Sem o canal, o polling de segurança de queries.ts mantém o quadro correto.
 */
export function useLeadsRealtime(openConversationId: string | null) {
  const queryClient = useQueryClient();
  const openConversationRef = useRef(openConversationId);

  useEffect(() => {
    openConversationRef.current = openConversationId;
  }, [openConversationId]);

  useEffect(() => {
    let cancelled = false;
    let client: SupabaseClient<Database> | null = null;
    let channel: RealtimeChannel | null = null;
    let renewTimer: ReturnType<typeof setTimeout> | undefined;
    let flushTimer: ReturnType<typeof setTimeout> | undefined;
    const dirtyConversations = new Set<string>();

    const flush = () => {
      flushTimer = undefined;
      void queryClient.invalidateQueries({ queryKey: LEADS_KEY });
      const open = openConversationRef.current;
      if (open && dirtyConversations.has(open)) {
        void queryClient.invalidateQueries({ queryKey: whatsappConversationKey(open) });
      }
      dirtyConversations.clear();
    };
    const scheduleFlush = () => {
      flushTimer ??= setTimeout(flush, DEBOUNCE_MS);
    };

    const subscribe = (realtimeClient: SupabaseClient<Database>) =>
      realtimeClient
        .channel("crm-leads")
        .on("postgres_changes", { event: "*", schema: "public", table: "crm_leads" }, scheduleFlush)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "whatsapp_messages" },
          (payload) => {
            const row = payload.new as MessageRow;
            if (row.conversation_id) dirtyConversations.add(row.conversation_id);
            scheduleFlush();
          },
        )
        .subscribe((status) => {
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            console.error("crm realtime: canal indisponível, usando só o polling", { status });
          }
        });

    const authorize = async () => {
      try {
        const credentials = await getRealtimeCredentialsFn();
        if (cancelled) return;
        client ??= createBrowserRealtimeClient();
        client.realtime.setAuth(credentials.accessToken);
        channel ??= subscribe(client);
        const renewIn = credentials.expiresAt * 1000 - Date.now() - TOKEN_RENEW_MARGIN_MS;
        renewTimer = setTimeout(() => void authorize(), Math.max(renewIn, MIN_RETRY_MS));
      } catch (error) {
        if (cancelled || isAuthError(error)) return;
        console.error("crm realtime: falha ao autorizar o canal", {
          message: error instanceof Error ? error.message : "desconhecido",
        });
        renewTimer = setTimeout(() => void authorize(), MIN_RETRY_MS);
      }
    };

    void authorize();

    return () => {
      cancelled = true;
      clearTimeout(renewTimer);
      clearTimeout(flushTimer);
      if (client && channel) void client.removeChannel(channel);
      client?.realtime.disconnect();
    };
  }, [queryClient]);
}
