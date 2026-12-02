import { z } from "zod";

const inngestEnvSchema = z
  .object({
    INNGEST_DEV: z.enum(["0", "1"]).optional(),
    INNGEST_EVENT_KEY: z.string().min(1).optional(),
    INNGEST_SIGNING_KEY: z.string().min(1).optional(),
    VERCEL_ENV: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.INNGEST_DEV === "1") {
      // Modo dev desliga a verificacao de assinatura: nunca em producao.
      if (env.VERCEL_ENV === "production") {
        ctx.addIssue({
          code: "custom",
          path: ["INNGEST_DEV"],
          message: "INNGEST_DEV nao pode estar ativo em producao",
        });
      }
      return;
    }
    for (const key of ["INNGEST_EVENT_KEY", "INNGEST_SIGNING_KEY"] as const) {
      if (!env[key]) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} é obrigatória fora do modo dev`,
        });
      }
    }
  });

export type InngestEnv = z.infer<typeof inngestEnvSchema>;

/** Valida só quando chamada (nunca no import nem no build). Fora de INNGEST_DEV=1 exige as duas chaves. */
export function readInngestEnv(source: Record<string, unknown> = process.env): InngestEnv {
  return inngestEnvSchema.parse(source);
}
