import { isIP } from "node:net";

/** Porta do servidor: `PORT` (injetada pelo Render), depois `VOICE_PORT` (uso local), depois 3001. */
export const DEFAULT_VOICE_PORT = 3001;

export function resolvePort(env: Readonly<Record<string, string | undefined>>): number {
  for (const raw of [env.PORT, env.VOICE_PORT]) {
    const port = Number(raw);
    if (raw && Number.isInteger(port) && port > 0 && port < 65_536) return port;
  }
  return DEFAULT_VOICE_PORT;
}

/** `VOICE_ALLOWED_ORIGINS`: origens separadas por vírgula, sem barra final. Vazio = qualquer origem (comportamento anterior). */
export function parseAllowedOrigins(raw: string | undefined): readonly string[] {
  return (raw ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter((origin) => origin.length > 0);
}

/**
 * Valor de `access-control-allow-origin` para a requisição, ou `null` quando a origem não é permitida.
 * Com lista, devolve a própria origem (e quem chama deve mandar `vary: origin`). Sem lista: `*` em
 * desenvolvimento e nenhuma origem em produção (`NODE_ENV=production`), para um esquecimento não abrir a API.
 */
export function resolveCorsOrigin(
  requestOrigin: string | undefined,
  allowed: readonly string[],
  isProduction: boolean,
): string | null {
  if (allowed.length === 0) return isProduction ? null : "*";
  if (!requestOrigin) return null;
  return allowed.includes(requestOrigin) ? requestOrigin : null;
}

/** Só o valor exato `true` liga o acesso por telefone (histórico e memória), que ainda não tem login. */
export function isPhoneDataEnabled(env: Readonly<Record<string, string | undefined>>): boolean {
  return env.VOICE_PHONE_DATA_ENABLED === "true";
}

/**
 * Só o valor exato `true` pausa as ligações novas (manutenção). Ligações em andamento seguem; a pausa
 * só recusa `POST /api/voice/session`.
 */
export function isCallsPaused(env: Readonly<Record<string, string | undefined>>): boolean {
  return env.VOICE_CALLS_PAUSED === "true";
}

const PHONE_HASH_KEY_MIN_CHARS = 32;

/** `VOICE_PHONE_HASH_KEY`: chave do HMAC do telefone nas tentativas. Menos de 32 caracteres vale como ausente. */
export function resolvePhoneHashKey(
  env: Readonly<Record<string, string | undefined>>,
): string | null {
  const key = env.VOICE_PHONE_HASH_KEY?.trim();
  return key && key.length >= PHONE_HASH_KEY_MIN_CHARS ? key : null;
}

/** Subida do Speech Engine: até 5 tentativas em ~55 s (3 + 7 + 15 + 30). Dá para o ElevenLabs voltar sem deixar o deploy preso. */
export const ENGINE_BOOT_RETRY_DELAYS_MS: readonly number[] = [3_000, 7_000, 15_000, 30_000];

export const PAUSED_MESSAGE = "O Guia está em manutenção, volte em alguns minutos";
export const PAUSED_RETRY_AFTER_SECONDS = 120;
export const STARTING_MESSAGE = "O Guia está iniciando. Tente de novo em alguns segundos.";

/** O cabeçalho que pula o aviso do ngrok só faz sentido quando o túnel é do ngrok. */
export function isNgrokUrl(wsUrl: string): boolean {
  try {
    return new URL(wsUrl).hostname.includes("ngrok");
  } catch {
    return false;
  }
}

type HeaderBag = Readonly<Record<string, string | string[] | undefined>>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
}

const IPV6_GROUPS = 8;
const IPV6_PREFIX_GROUPS = 4; // /64

/** Expande um IPv6 válido nos 8 grupos de 16 bits; `null` se não for IPv6 ou tiver IPv4 embutido fora do formato mapeado. */
function expandIpv6(ip: string): readonly number[] | null {
  const [head = "", tail, extra] = ip.split("::");
  if (extra !== undefined) return null;
  const toGroups = (part: string) => (part === "" ? [] : part.split(":"));
  const headGroups = toGroups(head);
  const tailGroups = tail === undefined ? [] : toGroups(tail);
  const missing = IPV6_GROUPS - headGroups.length - tailGroups.length;
  if (tail === undefined ? missing !== 0 : missing < 1) return null;
  const all = [
    ...headGroups,
    ...Array<string>(tail === undefined ? 0 : missing).fill("0"),
    ...tailGroups,
  ];
  const numbers = all.map((group) => (/^[0-9a-f]{1,4}$/i.test(group) ? parseInt(group, 16) : NaN));
  return numbers.some(Number.isNaN) ? null : numbers;
}

/**
 * Chave de limite do IP: IPv4 como está; IPv6 agrupado por /64 (uma casa inteira tem milhões de
 * endereços, e quem alterna dentro do /64 não pode escapar do limite). IPv4 mapeado em IPv6 vira IPv4.
 */
export function ipRateKey(ip: string): string {
  const withoutZone = ip.split("%")[0] ?? ip;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(withoutZone);
  if (mapped?.[1]) return mapped[1];
  if (isIP(withoutZone) !== 6) return withoutZone;
  const groups = expandIpv6(withoutZone);
  if (!groups) return withoutZone;
  return `${groups
    .slice(0, IPV6_PREFIX_GROUPS)
    .map((group) => group.toString(16))
    .join(":")}::/64`;
}

/**
 * IP de quem chamou, como chave de limite. Cabeçalhos de IP vêm do cliente e são forjáveis, então só
 * vale o que a infraestrutura confiável escreve: `trustedHeader` (`VOICE_TRUSTED_IP_HEADER`, no Render
 * `cf-connecting-ip`). Sem ele, ou com valor que não seja IP, usa o endereço do socket. Nunca lê
 * `x-forwarded-for` por conta própria.
 */
export function resolveClientIp(
  headers: HeaderBag,
  remoteAddress: string | undefined,
  trustedHeader?: string,
): string {
  const name = trustedHeader?.trim().toLowerCase();
  const fromHeader = name ? firstValue(headers[name])?.split(",")[0]?.trim() : undefined;
  const candidates = [fromHeader, remoteAddress];
  const found = candidates.find(
    (candidate) => candidate && isIP(candidate.split("%")[0] ?? "") !== 0,
  );
  return found ? ipRateKey(found) : "unknown";
}
