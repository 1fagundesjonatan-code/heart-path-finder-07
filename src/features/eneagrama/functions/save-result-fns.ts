import { createServerFn } from "@tanstack/react-start";
import { clientIp } from "@/lib/client-ip.server";
import { saveResultInputSchema, trackCompletedInputSchema } from "../schemas";
import { saveResult, trackTestCompleted } from "./save-result.server";

export type { SaveResultReason, SaveResultResponse } from "./save-result.server";

// public-server-fn: cartão público do teste; protegido por honeypot, tempo mínimo, rate limit por IP e limite por contato no banco.
export const saveResultFn = createServerFn({ method: "POST" })
  // O Zod roda dentro do handler: entrada inválida volta como `invalid` ("confira os seus dados"),
  // não como exceção, que o navegador mostraria como queda de conexão.
  .inputValidator((data: unknown) => data)
  .handler(({ data }) => saveResult(data, clientIp()));

// public-server-fn: evento anônimo de conclusão (sem dado pessoal); rate limit por IP.
export const trackTestCompletedFn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => trackCompletedInputSchema.parse(data))
  .handler(({ data }) => trackTestCompleted(data.attemptId, clientIp()));
