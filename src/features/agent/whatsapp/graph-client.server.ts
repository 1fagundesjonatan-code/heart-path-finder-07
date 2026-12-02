import { z } from "zod";

const DEFAULT_TIMEOUT_MS = 15_000;
const PHONE_FIELDS =
  "id,display_phone_number,verified_name,quality_rating,is_on_biz_app,platform_type";

export class GraphApiError extends Error {
  readonly status: number;
  readonly code: number | null;
  readonly fbtraceId: string | null;

  constructor(
    message: string,
    details: { status: number; code?: number | null; fbtraceId?: string | null; cause?: unknown },
  ) {
    super(message, { cause: details.cause });
    this.name = "GraphApiError";
    this.status = details.status;
    this.code = details.code ?? null;
    this.fbtraceId = details.fbtraceId ?? null;
  }

  /** Rede, timeout, 5xx e 429: vale tentar de novo. 4xx é definitivo. */
  get isTransient(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }

  /** Token inválido ou expirado (190) ou sem permissão (10, 200). */
  get isAuthFailure(): boolean {
    return this.code === 190 || this.code === 10 || this.code === 200;
  }
}

const errorBodySchema = z.object({
  error: z.object({
    code: z.number().optional(),
    fbtrace_id: z.string().optional(),
  }),
});

const phoneNumberSchema = z.object({
  id: z.string(),
  display_phone_number: z.string().optional(),
  verified_name: z.string().optional(),
  quality_rating: z.string().optional(),
  is_on_biz_app: z.boolean().optional(),
  platform_type: z.string().optional(),
});

export type PhoneNumberInfo = {
  id: string;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  qualityRating: string | null;
  isOnBizApp: boolean;
  platformType: string | null;
};

const tokenSchema = z.object({ access_token: z.string().min(1) });
const phoneListSchema = z.object({ data: z.array(phoneNumberSchema) });
const sendSchema = z.object({ messages: z.array(z.object({ id: z.string().min(1) })).min(1) });
const successSchema = z.object({ success: z.boolean() });
const inspectTokenSchema = z.object({
  data: z.object({
    is_valid: z.boolean(),
    expires_at: z.number().optional(),
    scopes: z.array(z.string()).optional(),
  }),
});
const debugTokenSchema = z.object({
  data: z.object({
    granular_scopes: z
      .array(z.object({ scope: z.string(), target_ids: z.array(z.string()).optional() }))
      .optional(),
  }),
});

export type SendTextArgs = {
  phoneNumberId: string;
  token: string;
  /** Telefone (wa_id). Prevalece sobre `recipient` quando os dois existem. */
  to?: string;
  /** BSUID, para contato sem telefone. */
  recipient?: string;
  body: string;
};

type Config = { version: string; appId?: string; appSecret?: string };
type Options = { fetchImpl?: typeof fetch; timeoutMs?: number };

function toPhoneInfo(raw: z.infer<typeof phoneNumberSchema>): PhoneNumberInfo {
  return {
    id: raw.id,
    displayPhoneNumber: raw.display_phone_number ?? null,
    verifiedName: raw.verified_name ?? null,
    qualityRating: raw.quality_rating ?? null,
    isOnBizApp: raw.is_on_biz_app ?? false,
    platformType: raw.platform_type ?? null,
  };
}

/**
 * Cliente mínimo da Graph API. Nunca coloca token em mensagem de erro nem em log: o erro leva só
 * status, `code` e `fbtrace_id` da Meta.
 */
export function createGraphClient(config: Config, options: Options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const base = `https://graph.facebook.com/${config.version}`;

  async function call<S extends z.ZodTypeAny>(
    schema: S,
    path: string,
    init: { method?: string; token?: string; query?: Record<string, string>; body?: unknown } = {},
  ): Promise<z.infer<S>> {
    const url = new URL(`${base}${path}`);
    for (const [key, value] of Object.entries(init.query ?? {})) url.searchParams.set(key, value);

    let response: Response;
    try {
      response = await fetchImpl(url, {
        method: init.method ?? "GET",
        headers: {
          ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
          ...(init.body ? { "Content-Type": "application/json" } : {}),
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new GraphApiError("Falha de rede ao chamar a Graph API", { status: 0, cause: error });
    }

    const json: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const parsed = errorBodySchema.safeParse(json);
      throw new GraphApiError(`Graph API respondeu ${response.status}`, {
        status: response.status,
        code: parsed.success ? (parsed.data.error.code ?? null) : null,
        fbtraceId: parsed.success ? (parsed.data.error.fbtrace_id ?? null) : null,
      });
    }
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      throw new GraphApiError("Resposta inesperada da Graph API", {
        status: response.status,
        cause: parsed.error,
      });
    }
    return parsed.data;
  }

  const requireApp = () => {
    if (!config.appId || !config.appSecret) throw new Error("Graph client sem credenciais do app");
    return { appId: config.appId, appSecret: config.appSecret };
  };
  const id = encodeURIComponent;

  return {
    async exchangeCode(code: string): Promise<{ accessToken: string }> {
      const { appId, appSecret } = requireApp();
      const data = await call(tokenSchema, "/oauth/access_token", {
        query: { client_id: appId, client_secret: appSecret, code },
      });
      return { accessToken: data.access_token };
    },

    /** Descobre o WABA concedido ao token pelos escopos granulares (quando o navegador não mandou). */
    async discoverWabaId(token: string): Promise<string | null> {
      const { appId, appSecret } = requireApp();
      const data = await call(debugTokenSchema, "/debug_token", {
        query: { input_token: token, access_token: `${appId}|${appSecret}` },
      });
      const scope = data.data.granular_scopes?.find(
        (s) => s.scope === "whatsapp_business_management",
      );
      return scope?.target_ids?.[0] ?? null;
    },

    /** Escopos e validade do token. `expiresAt` null = nunca expira (a Meta manda expires_at 0). */
    async inspectToken(
      token: string,
    ): Promise<{ isValid: boolean; scopes: string[]; expiresAt: number | null }> {
      const { appId, appSecret } = requireApp();
      const data = await call(inspectTokenSchema, "/debug_token", {
        query: { input_token: token, access_token: `${appId}|${appSecret}` },
      });
      return {
        isValid: data.data.is_valid,
        scopes: data.data.scopes ?? [],
        expiresAt: data.data.expires_at ? data.data.expires_at : null,
      };
    },

    async listPhoneNumbers(wabaId: string, token: string): Promise<PhoneNumberInfo[]> {
      const data = await call(phoneListSchema, `/${id(wabaId)}/phone_numbers`, {
        token,
        query: { fields: PHONE_FIELDS },
      });
      return data.data.map(toPhoneInfo);
    },

    async getPhoneNumber(phoneNumberId: string, token: string): Promise<PhoneNumberInfo> {
      const data = await call(phoneNumberSchema, `/${id(phoneNumberId)}`, {
        token,
        query: { fields: PHONE_FIELDS },
      });
      return toPhoneInfo(data);
    },

    async subscribeApp(wabaId: string, token: string): Promise<void> {
      await call(successSchema, `/${id(wabaId)}/subscribed_apps`, { method: "POST", token });
    },

    async unsubscribeApp(wabaId: string, token: string): Promise<void> {
      await call(successSchema, `/${id(wabaId)}/subscribed_apps`, { method: "DELETE", token });
    },

    async sendText(args: SendTextArgs): Promise<{ wamid: string }> {
      const target = args.to ? { to: args.to } : { recipient: args.recipient };
      const data = await call(sendSchema, `/${id(args.phoneNumberId)}/messages`, {
        method: "POST",
        token: args.token,
        body: {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          ...target,
          type: "text",
          text: { body: args.body },
        },
      });
      return { wamid: data.messages[0]?.id ?? "" };
    },

    /** Marca como lida e mostra "digitando" (some ao responder ou em 25 s). */
    async markReadWithTyping(args: {
      phoneNumberId: string;
      token: string;
      wamid: string;
    }): Promise<void> {
      await call(successSchema, `/${id(args.phoneNumberId)}/messages`, {
        method: "POST",
        token: args.token,
        body: {
          messaging_product: "whatsapp",
          status: "read",
          message_id: args.wamid,
          typing_indicator: { type: "text" },
        },
      });
    },
  };
}

export type GraphClient = ReturnType<typeof createGraphClient>;
