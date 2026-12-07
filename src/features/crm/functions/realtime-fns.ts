import { createServerFn } from "@tanstack/react-start";
import { requireRole } from "@/features/auth/functions/require-role";

export type RealtimeCredentials = { accessToken: string; expiresAt: number };

/**
 * A sessão é httpOnly, então o navegador não consegue assinar o canal Realtime sozinho.
 * Entrega o JWT de curta duração só a admin, para o `postgres_changes` aplicar a RLS dele.
 */
export const getRealtimeCredentialsFn = createServerFn({ method: "GET" })
  .middleware([requireRole(["admin"])])
  .handler(async ({ context }): Promise<RealtimeCredentials> => {
    const { data, error } = await context.supabase.auth.getSession();
    if (error || !data.session) {
      console.error("getRealtimeCredentials: sem sessão", { code: error?.code });
      throw new Error("Não foi possível iniciar a atualização em tempo real.", { cause: error });
    }
    return {
      accessToken: data.session.access_token,
      expiresAt: data.session.expires_at ?? Math.floor(Date.now() / 1000) + 600,
    };
  });
