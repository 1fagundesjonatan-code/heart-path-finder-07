const SDK_URL = "https://connect.facebook.net/pt_BR/sdk.js";
const SIGNUP_TIMEOUT_MS = 5 * 60 * 1000;
const CANCELLED_MESSAGE = "Conexão cancelada. Nada foi alterado.";

type LoginResponse = { authResponse?: { code?: string } | null };

export type FacebookSdk = {
  init: (params: { appId: string; version: string; xfbml: boolean }) => void;
  login: (callback: (response: LoginResponse) => void, options: Record<string, unknown>) => void;
};

declare global {
  interface Window {
    FB?: FacebookSdk;
    fbAsyncInit?: () => void;
  }
}

export type SignupEvent =
  | { kind: "finish"; wabaId: string | null; phoneNumberId: string | null }
  | { kind: "cancel" }
  | { kind: "error"; message: string | null };

export type SignupResult = { code: string; wabaId?: string; phoneNumberId?: string };

export class SignupError extends Error {}

const FINISH_EVENTS = new Set(["FINISH", "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"]);

function isFacebookOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname;
    return host === "facebook.com" || host.endsWith(".facebook.com");
  } catch {
    return false;
  }
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Interpreta a mensagem do popup. Retorna null para qualquer coisa que não seja do Embedded Signup. */
export function parseSignupMessage(origin: string, raw: unknown): SignupEvent | null {
  if (!isFacebookOrigin(origin) || typeof raw !== "string") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const message = parsed as { type?: unknown; event?: unknown; data?: unknown };
  if (message.type !== "WA_EMBEDDED_SIGNUP" || typeof message.event !== "string") return null;

  const data =
    typeof message.data === "object" && message.data !== null
      ? (message.data as Record<string, unknown>)
      : {};

  if (FINISH_EVENTS.has(message.event)) {
    return {
      kind: "finish",
      wabaId: asString(data.waba_id),
      phoneNumberId: asString(data.phone_number_id),
    };
  }
  if (message.event === "CANCEL") return { kind: "cancel" };
  if (message.event === "ERROR") return { kind: "error", message: asString(data.error_message) };
  return null;
}

let sdkPromise: Promise<FacebookSdk> | null = null;

/** Carrega o SDK uma única vez, só quando a aba WhatsApp precisa dele. */
export function loadFacebookSdk(appId: string, version: string): Promise<FacebookSdk> {
  if (sdkPromise) return sdkPromise;
  const promise = new Promise<FacebookSdk>((resolve, reject) => {
    window.fbAsyncInit = () => {
      if (!window.FB) return reject(new SignupError("SDK do Facebook indisponível."));
      window.FB.init({ appId, version, xfbml: false });
      resolve(window.FB);
    };
    const script = document.createElement("script");
    script.src = SDK_URL;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onerror = () => {
      script.remove();
      reject(new SignupError("Não foi possível carregar o SDK do Facebook."));
    };
    document.body.appendChild(script);
  });
  promise.catch(() => {
    sdkPromise = null;
  });
  sdkPromise = promise;
  return promise;
}

/** Espera o `code` do login e o evento do popup (ordem não garantida) e devolve os dois juntos. */
export function runEmbeddedSignup(sdk: FacebookSdk, configId: string): Promise<SignupResult> {
  return new Promise<SignupResult>((resolve, reject) => {
    let code: string | null = null;
    let finish: Extract<SignupEvent, { kind: "finish" }> | null = null;

    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
    const fail = (message: string) => {
      cleanup();
      reject(new SignupError(message));
    };
    const trySettle = () => {
      if (!code || !finish) return;
      cleanup();
      resolve({
        code,
        wabaId: finish.wabaId ?? undefined,
        phoneNumberId: finish.phoneNumberId ?? undefined,
      });
    };
    function onMessage(event: MessageEvent) {
      const parsed = parseSignupMessage(event.origin, event.data);
      if (!parsed) return;
      if (parsed.kind === "finish") {
        finish = parsed;
        trySettle();
      } else if (parsed.kind === "cancel") {
        fail(CANCELLED_MESSAGE);
      } else {
        fail(parsed.message ?? "A Meta informou um erro durante a conexão.");
      }
    }
    const timer = setTimeout(
      () =>
        fail(
          "O tempo para concluir a conexão acabou. Clique em Conectar e refaça o passo a passo.",
        ),
      SIGNUP_TIMEOUT_MS,
    );

    window.addEventListener("message", onMessage);
    sdk.login(
      (response) => {
        const received = response.authResponse?.code;
        if (!received) return fail(CANCELLED_MESSAGE);
        code = received;
        trySettle();
      },
      {
        config_id: configId,
        response_type: "code",
        override_default_response_type: true,
        extras: {
          setup: {},
          featureType: "whatsapp_business_app_onboarding",
          sessionInfoVersion: "3",
        },
      },
    );
  });
}
