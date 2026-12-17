type CounterRow = { channel: string; count: number };

/** Totais do período, geral e por canal (ordem decrescente; empate pelo nome do canal). */
export function summarizeSafetyCounters(rows: readonly CounterRow[]): {
  total: number;
  byChannel: { channel: string; count: number }[];
} {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.channel, (totals.get(row.channel) ?? 0) + row.count);
  const byChannel = [...totals.entries()]
    .map(([channel, count]) => ({ channel, count }))
    .sort((a, b) => b.count - a.count || a.channel.localeCompare(b.channel));
  return { total: byChannel.reduce((sum, item) => sum + item.count, 0), byChannel };
}
