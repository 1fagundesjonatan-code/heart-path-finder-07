export const AGENT_REPLYING_TTL_MS = 2 * 60 * 1000;

/** O marcador some quando a resposta termina; o TTL cobre job que morreu sem limpar. */
export function isAgentReplying(since: string | null, nowMs: number): boolean {
  if (!since) return false;
  const elapsed = nowMs - new Date(since).getTime();
  return Number.isFinite(elapsed) && elapsed >= 0 && elapsed < AGENT_REPLYING_TTL_MS;
}
