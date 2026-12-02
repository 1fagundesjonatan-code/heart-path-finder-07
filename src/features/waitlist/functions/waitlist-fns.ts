import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { createServiceRoleClient } from "@/integrations/supabase/admin-client.server";
import { buildCaptureLeadArgs } from "../build-lead";
import { isRateLimited } from "../rate-limit";
import { MIN_FILL_MS, waitlistInputSchema } from "../schemas";

export type JoinWaitlistResult = { ok: true } | { ok: false; message: string };

const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;

function clientIp(): string | null {
  const forwarded =
    getRequestHeader("x-vercel-forwarded-for") ?? getRequestHeader("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || getRequestHeader("x-real-ip") || null;
}

// public-server-fn: formulário público da lista de espera; protegido por honeypot, tempo mínimo e rate limit por IP.
export const joinWaitlistFn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => waitlistInputSchema.parse(data))
  .handler(async ({ data }): Promise<JoinWaitlistResult> => {
    if (data.website !== "") return { ok: true };
    if (Date.now() - data.startedAt < MIN_FILL_MS) {
      return { ok: false, message: "Confira os dados e envie novamente." };
    }
    const ip = clientIp();
    // Sem IP conhecido nao limita: uma chave unica bloquearia todo mundo junto.
    if (ip && isRateLimited(`waitlist:${ip}`, RATE_LIMIT, RATE_WINDOW_MS)) {
      return { ok: false, message: "Muitas tentativas. Aguarde alguns minutos e tente de novo." };
    }

    const { error } = await createServiceRoleClient().rpc(
      "capture_lead",
      buildCaptureLeadArgs(data),
    );
    if (!error) return { ok: true };

    console.error("joinWaitlist: falha ao gravar lead", { code: error.code });
    if (error.code === "22023") {
      return { ok: false, message: "Confira seus dados e tente novamente." };
    }
    return {
      ok: false,
      message: "Não foi possível entrar na lista agora. Tente de novo em instantes.",
    };
  });
