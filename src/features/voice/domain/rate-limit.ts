/**
 * Limite de uso em memória, janela deslizante. A decisão é uma função pura sobre listas imutáveis de
 * instantes; só o `Map` do limitador troca de valor (nunca muta uma lista). Vale para uma instância:
 * o servidor de voz roda com uma só (as ligações são WebSocket com estado local).
 */

export type RateLimitRule = { readonly limit: number; readonly windowMs: number };

export type RateLimitDecision =
  { readonly allowed: true } | { readonly allowed: false; readonly retryAfterMs: number };

/** Instantes (ms) das tentativas aceitas ainda dentro da janela, em ordem crescente. */
export type RateLimitHits = readonly number[];

export type RateLimitEvaluation = {
  readonly hits: RateLimitHits;
  readonly decision: RateLimitDecision;
};

/** Avalia uma tentativa em `now`. Aceita: devolve os instantes com `now` somado. Negada: devolve só os instantes vivos. */
export function evaluateRateLimit(
  hits: RateLimitHits,
  now: number,
  rule: RateLimitRule,
): RateLimitEvaluation {
  const alive = hits.filter((hit) => hit > now - rule.windowMs);
  if (alive.length >= rule.limit) {
    const oldest = alive[0] ?? now;
    return {
      hits: alive,
      decision: { allowed: false, retryAfterMs: Math.max(oldest + rule.windowMs - now, 1) },
    };
  }
  return { hits: [...alive, now], decision: { allowed: true } };
}

export type RateLimitCheck<Scope extends string> = { readonly scope: Scope; readonly key: string };

export type RateLimiter<Scope extends string> = {
  /**
   * Confere todas as chaves de uma vez: só registra a tentativa se TODAS passarem, para uma chave
   * negada não gastar a cota das outras. Negada: o maior `retryAfterMs` entre as negadas.
   */
  check(checks: readonly RateLimitCheck<Scope>[], now: number): RateLimitDecision;
};

/** Teto de chaves vivas: acima disso (e sem nada vencido para varrer) o limitador nega em vez de crescer sem limite. */
export const MAX_TRACKED_KEYS = 50_000;

export function createRateLimiter<Scope extends string>(
  rules: Readonly<Record<Scope, RateLimitRule>>,
  maxKeys: number = MAX_TRACKED_KEYS,
): RateLimiter<Scope> {
  const store = new Map<string, RateLimitHits>();
  const entryKey = (check: RateLimitCheck<Scope>) => `${check.scope}:${check.key}`;

  function sweep(now: number): void {
    for (const [key, hits] of store) {
      const scope = key.slice(0, key.indexOf(":")) as Scope;
      const { windowMs } = rules[scope];
      const last = hits[hits.length - 1];
      if (last === undefined || last <= now - windowMs) store.delete(key);
    }
  }

  return {
    check(checks, now) {
      if (store.size >= maxKeys) sweep(now);
      const evaluations = checks.map((check) => ({
        key: entryKey(check),
        ...evaluateRateLimit(store.get(entryKey(check)) ?? [], now, rules[check.scope]),
      }));
      const denied = evaluations.flatMap((e) =>
        e.decision.allowed ? [] : [e.decision.retryAfterMs],
      );
      if (denied.length > 0) return { allowed: false, retryAfterMs: Math.max(...denied) };
      const newKeys = evaluations.filter((e) => !store.has(e.key)).length;
      if (store.size + newKeys > maxKeys) {
        const longest = Math.max(...checks.map((c) => rules[c.scope].windowMs));
        return { allowed: false, retryAfterMs: longest };
      }
      for (const e of evaluations) store.set(e.key, e.hits);
      return { allowed: true };
    },
  };
}
