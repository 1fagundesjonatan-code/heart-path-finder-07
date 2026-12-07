import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readPublicEnv } from "./env";
import type { Database } from "./types";

/**
 * Cliente anônimo do navegador, sem sessão. Serve só para upload por URL assinada
 * (o token assinado autoriza). A sessão do usuário é httpOnly e fica no servidor.
 */
export function createBrowserUploadClient(): SupabaseClient<Database> {
  const env = readPublicEnv(import.meta.env);
  return createClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Cliente do navegador só para Realtime: o chamador injeta o JWT com `realtime.setAuth`. */
export function createBrowserRealtimeClient(): SupabaseClient<Database> {
  return createBrowserUploadClient();
}
