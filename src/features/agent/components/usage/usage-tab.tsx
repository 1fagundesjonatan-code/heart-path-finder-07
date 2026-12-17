import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { queryRetry } from "@/features/auth/error-codes";
import { getSafetySummaryFn, type SafetyCounterRow } from "../../functions/safety-fns";
import { summarizeSafetyCounters } from "../../domain/safety-summary";

const WINDOW_DAYS = 30;
const CHANNEL_LABEL: Record<string, string> = {
  playground: "Rascunho (teste da equipe)",
  whatsapp: "WhatsApp",
  app: "Aplicativo",
  guide: "Site (visitante)",
};
const SOURCE_LABEL: Record<string, string> = {
  user_text: "Mensagem da pessoa",
  model_reply: "Resposta do agente",
};

function formatDay(day: string): string {
  const [year, month, date] = day.split("-");
  return `${date}/${month}/${year}`;
}

export function UsageTab() {
  const summary = useQuery({
    queryKey: ["admin", "agent", "safety-summary", WINDOW_DAYS],
    queryFn: () => getSafetySummaryFn({ data: { days: WINDOW_DAYS } }),
    retry: queryRetry,
  });

  return (
    <section aria-labelledby="usage-safety-title" className="max-w-3xl space-y-4">
      <div className="space-y-1">
        <h2 id="usage-safety-title" className="flex items-center gap-2 font-serif text-xl">
          <ShieldAlert className="size-5" aria-hidden="true" />
          Acionamentos de segurança
        </h2>
        <p className="text-sm text-muted-foreground">
          Quantas vezes o piso de segurança foi acionado nos últimos {WINDOW_DAYS} dias, por canal.
          São só contagens: nenhum dado identifica a pessoa, a conversa ou o conteúdo.
        </p>
      </div>

      {summary.isPending && (
        <div className="space-y-2" aria-busy="true" aria-label="Carregando">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}

      {summary.isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm"
        >
          <span className="min-w-0 flex-1">
            Não foi possível carregar os acionamentos de segurança.
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => void summary.refetch()}>
            Tentar de novo
          </Button>
        </div>
      )}

      {summary.data && summary.data.length === 0 && (
        <p className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          Nenhum acionamento de segurança nos últimos {WINDOW_DAYS} dias.
        </p>
      )}

      {summary.data && summary.data.length > 0 && <SummaryTable rows={summary.data} />}
    </section>
  );
}

function SummaryTable({ rows }: { rows: SafetyCounterRow[] }) {
  const { total, byChannel } = summarizeSafetyCounters(rows);
  return (
    <div className="space-y-4">
      <ul className="flex flex-wrap gap-3" aria-label="Total por canal">
        {byChannel.map((item) => (
          <li key={item.channel} className="rounded-md border border-border px-4 py-2 text-sm">
            <span className="block text-xs text-muted-foreground">
              {CHANNEL_LABEL[item.channel] ?? item.channel}
            </span>
            <span className="text-lg font-medium tabular-nums">{item.count}</span>
          </li>
        ))}
        <li className="rounded-md border border-border bg-muted px-4 py-2 text-sm">
          <span className="block text-xs text-muted-foreground">Total</span>
          <span className="text-lg font-medium tabular-nums">{total}</span>
        </li>
      </ul>

      <Table>
        <TableCaption>Acionamentos por dia, canal e origem.</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Dia</TableHead>
            <TableHead>Canal</TableHead>
            <TableHead>Origem</TableHead>
            <TableHead className="text-right">Acionamentos</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={`${row.day}-${row.channel}-${row.source}`}>
              <TableCell className="tabular-nums">{formatDay(row.day)}</TableCell>
              <TableCell>{CHANNEL_LABEL[row.channel] ?? row.channel}</TableCell>
              <TableCell>{SOURCE_LABEL[row.source] ?? row.source}</TableCell>
              <TableCell className="text-right tabular-nums">{row.count}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
