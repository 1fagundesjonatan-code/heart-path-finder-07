import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import { decryptToken } from "./token-crypto.server";
import { getContactDailyLimit, getMetaEnv, getTokenEncryptionKey } from "./env.server";
import { createGraphClient } from "./graph-client.server";
import { createReplyGenerator, recordWhatsappCrisis } from "./generate-reply.server";
import type { LeadToolsFactory } from "./lead-tools-port";
import type { ReplyDeps } from "./reply.server";
import { createSupabaseStore } from "./supabase-store.server";

/** Monta as dependências reais do job de resposta. Lê env só quando chamada. */
export function createReplyDeps(leadTools: LeadToolsFactory): ReplyDeps {
  const admin = createServiceRoleClient();
  const meta = getMetaEnv();
  const key = getTokenEncryptionKey();
  return {
    store: createSupabaseStore(admin),
    graph: createGraphClient({ version: meta.META_GRAPH_VERSION }),
    decryptToken: (ciphertext) => decryptToken(ciphertext, key),
    generate: createReplyGenerator(admin, leadTools),
    recordCrisis: recordWhatsappCrisis,
    dailyLimit: getContactDailyLimit(),
  };
}
