const SERVICE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Janela de atendimento da Meta: aberta por menos de 24 h após a última mensagem do cliente. */
export function isWithinServiceWindow(
  lastInboundAt: Date | string | null | undefined,
  now: Date,
): boolean {
  if (!lastInboundAt) return false;
  const last = new Date(lastInboundAt).getTime();
  if (Number.isNaN(last)) return false;
  return now.getTime() - last < SERVICE_WINDOW_MS;
}
