import { useInfiniteQuery } from "@tanstack/react-query";
import { Download, Loader2, Target } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { downloadCsv } from "../domain/download";
import { leadsToCsv } from "../domain/csv";
import {
  consentLabel,
  formatDate,
  leadCampaignLabel,
  leadDisplayName,
  leadOriginLabel,
  STAGE_LABELS,
} from "../domain/labels";
import { exportLeadsFn, listLeadsFn } from "../functions/leads-fns";
import { LEADS_KEY } from "../query-keys";
import {
  CRM_STAGES,
  LEADS_EXPORT_LIMIT,
  originFilterSchema,
  stageFilterSchema,
  type LeadFilters,
  type LeadRow,
} from "../schemas";
import { ContactActions } from "./contact-actions";
import { LeadSheet } from "./lead-sheet";
import { useUpdateStage } from "./use-update-stage";

const SEARCH_DEBOUNCE_MS = 300;
const numberFormat = new Intl.NumberFormat("pt-BR");

function useDebouncedValue(value: string, delayMs: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export function LeadsList() {
  const [input, setInput] = useState("");
  const [stage, setStage] = useState<LeadFilters["stage"]>("leads");
  const [origin, setOrigin] = useState<LeadFilters["origin"]>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const search = useDebouncedValue(input.trim(), SEARCH_DEBOUNCE_MS);
  const filters: LeadFilters = { search: search || undefined, stage, origin };

  const { data, isPending, isError, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } =
    useInfiniteQuery({
      queryKey: [...LEADS_KEY, "list", filters],
      queryFn: ({ pageParam }) => listLeadsFn({ data: { ...filters, after: pageParam } }),
      initialPageParam: undefined as number | undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    });

  const leads = data?.pages.flatMap((page) => page.items) ?? [];
  const total = data?.pages[0]?.total ?? null;
  const selected = leads.find((lead) => lead.id === selectedId) ?? null;
  const hasFilters = search !== "" || stage !== "leads" || origin !== "all";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <div className="w-full space-y-2 sm:max-w-xs">
          <Label htmlFor="lead-search">Buscar por nome, e-mail ou telefone</Label>
          <Input
            id="lead-search"
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Maria, maria@exemplo.com ou 11 9"
            maxLength={100}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="lead-stage">Estágio</Label>
          <Select
            value={stage}
            onValueChange={(value) => {
              const parsed = stageFilterSchema.safeParse(value);
              if (parsed.success) setStage(parsed.data);
            }}
          >
            <SelectTrigger id="lead-stage" className="w-52">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="leads">Captados e qualificados</SelectItem>
              <SelectItem value="all">Todos os estágios</SelectItem>
              {CRM_STAGES.map((value) => (
                <SelectItem key={value} value={value}>
                  {STAGE_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="lead-origin">Origem</Label>
          <Select
            value={origin}
            onValueChange={(value) => {
              const parsed = originFilterSchema.safeParse(value);
              if (parsed.success) setOrigin(parsed.data);
            }}
          >
            <SelectTrigger id="lead-origin" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as origens</SelectItem>
              <SelectItem value="waitlist">Lista de espera</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <ExportButton filters={filters} disabled={isPending || isError || leads.length === 0} />
      </div>

      {isPending ? (
        <div role="status" aria-label="Carregando leads" className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : isError ? (
        <div role="alert" className="max-w-md border-l-2 border-destructive pl-4 text-sm">
          <p>Não foi possível carregar os leads.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : leads.length === 0 ? (
        <EmptyState hasFilters={hasFilters} />
      ) : (
        <>
          <p role="status" className="text-xs text-muted-foreground">
            {total !== null && `${numberFormat.format(total)} no total, `}
            {numberFormat.format(leads.length)} {leads.length === 1 ? "carregado" : "carregados"}
          </p>
          <LeadsTable leads={leads} onOpen={setSelectedId} />
          <LeadsCards leads={leads} onOpen={setSelectedId} />
          {hasNextPage && (
            <div className="flex justify-center">
              <Button
                variant="outline"
                disabled={isFetchingNextPage}
                onClick={() => fetchNextPage()}
              >
                {isFetchingNextPage && <Loader2 aria-hidden="true" className="animate-spin" />}
                Carregar mais
              </Button>
            </div>
          )}
        </>
      )}

      <LeadSheet lead={selected} onClose={() => setSelectedId(null)} />
    </div>
  );
}

function ExportButton({ filters, disabled }: { filters: LeadFilters; disabled: boolean }) {
  const [isExporting, setIsExporting] = useState(false);

  async function handleExport() {
    setIsExporting(true);
    try {
      const result = await exportLeadsFn({ data: filters });
      downloadCsv(leadsToCsv(result.items), `leads-${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success(
        result.truncated
          ? `Exportados os primeiros ${numberFormat.format(LEADS_EXPORT_LIMIT)} leads. Refine os filtros para o resto.`
          : `${numberFormat.format(result.items.length)} leads exportados.`,
      );
    } catch (error) {
      console.error("exportLeads: falha", error);
      toast.error("Não foi possível exportar os leads. Tente de novo.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <Button variant="outline" disabled={disabled || isExporting} onClick={handleExport}>
      {isExporting ? (
        <Loader2 aria-hidden="true" className="animate-spin" />
      ) : (
        <Download aria-hidden="true" />
      )}
      Exportar CSV
    </Button>
  );
}

function EmptyState({ hasFilters }: { hasFilters: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 border-y border-border py-14 text-center">
      <Target aria-hidden="true" className="size-8 text-muted-foreground" />
      <p className="max-w-sm text-sm text-muted-foreground">
        {hasFilters
          ? "Nenhum lead encontrado com esses filtros. Ajuste a busca, o estágio ou a origem."
          : "Ainda não há leads. Quem deixar contato na lista de espera aparece aqui."}
      </p>
    </div>
  );
}

function MarketingBadge({ lead }: { lead: LeadRow }) {
  const { marketing_consent: value, marketing_consent_pending: pending } = lead;
  return <Badge variant={value ? "default" : "outline"}>{consentLabel(value, pending)}</Badge>;
}

function QualifyButton({ lead }: { lead: LeadRow }) {
  const mutation = useUpdateStage();
  if (lead.stage !== "lead_captured") return null;
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={mutation.isPending}
      onClick={() => mutation.mutate({ id: lead.id, stage: "lead_qualified" })}
    >
      {mutation.isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
      Qualificar
    </Button>
  );
}

function OriginCell({ lead }: { lead: LeadRow }) {
  const campaign = leadCampaignLabel(lead);
  return (
    <>
      <span className="block">{leadOriginLabel(lead)}</span>
      {campaign && <span className="block text-xs text-muted-foreground">{campaign}</span>}
    </>
  );
}

function LeadsTable({ leads, onOpen }: { leads: LeadRow[]; onOpen: (id: number) => void }) {
  return (
    <div className="hidden md:block">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Nome</TableHead>
            <TableHead>E-mail</TableHead>
            <TableHead>Telefone</TableHead>
            <TableHead>Origem</TableHead>
            <TableHead>Marketing</TableHead>
            <TableHead>Estágio</TableHead>
            <TableHead>Data</TableHead>
            <TableHead>
              <span className="sr-only">Ações</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => {
            const name = leadDisplayName(lead);
            return (
              <TableRow key={lead.id}>
                <TableCell className="font-medium">
                  <button
                    type="button"
                    onClick={() => onOpen(lead.id)}
                    className="text-left underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-foreground"
                  >
                    {name}
                  </button>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {lead.email ?? "Sem e-mail"}
                </TableCell>
                <TableCell>
                  <span className="inline-flex items-center gap-1">
                    <span className="tabular-nums">{lead.phone ?? "Sem telefone"}</span>
                    <ContactActions phone={lead.phone} name={name} />
                  </span>
                </TableCell>
                <TableCell>
                  <OriginCell lead={lead} />
                </TableCell>
                <TableCell>
                  <MarketingBadge lead={lead} />
                </TableCell>
                <TableCell>{STAGE_LABELS[lead.stage]}</TableCell>
                <TableCell className="tabular-nums">{formatDate(lead.created_at)}</TableCell>
                <TableCell className="text-right">
                  <QualifyButton lead={lead} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

function LeadsCards({ leads, onOpen }: { leads: LeadRow[]; onOpen: (id: number) => void }) {
  return (
    <ul className="space-y-3 md:hidden">
      {leads.map((lead) => {
        const name = leadDisplayName(lead);
        return (
          <li key={lead.id} className="space-y-2 border border-border p-4">
            <button
              type="button"
              onClick={() => onOpen(lead.id)}
              className="block min-h-11 w-full text-left focus-visible:outline-2 focus-visible:outline-foreground"
            >
              <span className="block font-medium">{name}</span>
              <span className="block truncate text-sm text-muted-foreground">
                {lead.email ?? "Sem e-mail"}
              </span>
            </button>
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="tabular-nums">{lead.phone ?? "Sem telefone"}</span>
              <ContactActions phone={lead.phone} name={name} />
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>{leadOriginLabel(lead)}</span>
              <span>{STAGE_LABELS[lead.stage]}</span>
              <span className="tabular-nums">{formatDate(lead.created_at)}</span>
              <MarketingBadge lead={lead} />
            </div>
            <QualifyButton lead={lead} />
          </li>
        );
      })}
    </ul>
  );
}
