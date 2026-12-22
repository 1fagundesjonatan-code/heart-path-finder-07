import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CONSENT_LABELS,
  formatDate,
  formatDateTime,
  leadDisplayName,
  leadOriginLabel,
  STAGE_LABELS,
  PENDING_VERIFICATION_LABEL,
} from "../domain/labels";
import { getLeadConsentsFn } from "../functions/leads-fns";
import { EDITABLE_STAGES, type LeadRow, type LeadTouch } from "../schemas";
import { ContactActions } from "./contact-actions";
import { useUpdateStage } from "./use-update-stage";

export function LeadSheet({ lead, onClose }: { lead: LeadRow | null; onClose: () => void }) {
  return (
    <Sheet open={lead !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        {lead && <LeadDetail key={lead.id} lead={lead} />}
      </SheetContent>
    </Sheet>
  );
}

function LeadDetail({ lead }: { lead: LeadRow }) {
  const name = leadDisplayName(lead);
  return (
    <>
      <SheetHeader>
        <SheetTitle>{name}</SheetTitle>
        <SheetDescription>
          {[lead.email, lead.has_account ? "Já tem conta" : "Sem conta"]
            .filter(Boolean)
            .join(" · ")}
        </SheetDescription>
      </SheetHeader>

      <div className="mt-6 space-y-8">
        <Section title="Contato">
          <dl className="space-y-2 text-sm">
            <Row label="Telefone">
              <span className="inline-flex items-center gap-1">
                <span className="tabular-nums">{lead.phone ?? "Sem telefone"}</span>
                <ContactActions phone={lead.phone} name={name} />
              </span>
            </Row>
            <Row label="Origem">{leadOriginLabel(lead)}</Row>
            <Row label="Criado em">
              <span className="tabular-nums">{formatDateTime(lead.created_at)}</span>
            </Row>
            {lead.last_interaction_at && (
              <Row label="Última interação">
                <span className="tabular-nums">{formatDateTime(lead.last_interaction_at)}</span>
              </Row>
            )}
          </dl>
        </Section>

        <StageSection lead={lead} />

        <Section title="Primeiro toque">
          <Touch
            touch={lead.first_touch}
            channel={lead.first_channel}
            campaign={lead.first_campaign}
          />
        </Section>
        <Section title="Último toque">
          <Touch touch={lead.last_touch} />
        </Section>
        <ConsentsSection contactId={lead.id} />
      </div>
    </>
  );
}

function StageSection({ lead }: { lead: LeadRow }) {
  const mutation = useUpdateStage();
  const isEditable = (EDITABLE_STAGES as readonly string[]).includes(lead.stage);
  return (
    <Section title="Estágio">
      {isEditable ? (
        <div className="flex items-center gap-3">
          <Select
            value={lead.stage}
            disabled={mutation.isPending}
            onValueChange={(value) => {
              const stage = EDITABLE_STAGES.find((s) => s === value);
              if (stage && stage !== lead.stage) mutation.mutate({ id: lead.id, stage });
            }}
          >
            <SelectTrigger aria-label="Estágio do lead" className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EDITABLE_STAGES.map((stage) => (
                <SelectItem key={stage} value={stage}>
                  {STAGE_LABELS[stage]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {mutation.isPending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
        </div>
      ) : (
        <p className="text-sm">
          {STAGE_LABELS[lead.stage]}
          <span className="block text-muted-foreground">
            Este estágio é movido pelo produto e não pode ser alterado aqui.
          </span>
        </p>
      )}
    </Section>
  );
}

function ConsentsSection({ contactId }: { contactId: number }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["admin", "leads", "consents", contactId],
    queryFn: () => getLeadConsentsFn({ data: { contactId } }),
  });

  return (
    <Section title="Consentimentos">
      {isPending ? (
        <div role="status" aria-label="Carregando consentimentos" className="space-y-2">
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-full" />
        </div>
      ) : isError ? (
        <div role="alert" className="border-l-2 border-destructive pl-4 text-sm">
          <p>Não foi possível carregar os consentimentos.</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
            Tentar de novo
          </Button>
        </div>
      ) : data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum consentimento registrado.</p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {data.map((consent) => (
            <li key={consent.consent_type} className="flex justify-between gap-4 py-2">
              <span>{CONSENT_LABELS[consent.consent_type]}</span>
              <span className="shrink-0 text-right text-muted-foreground">
                <span className={consent.granted ? "text-foreground" : ""}>
                  {consent.granted ? "Concedido" : "Revogado"}
                </span>
                {consent.verified_at ? null : (
                  <Badge variant="outline" className="ml-2">
                    {PENDING_VERIFICATION_LABEL}
                  </Badge>
                )}
                {" em "}
                <span className="tabular-nums">{formatDate(consent.created_at)}</span>
                {` (v. ${consent.document_version})`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function Touch({
  touch,
  channel,
  campaign,
}: {
  touch: LeadTouch;
  channel?: string | null;
  campaign?: string | null;
}) {
  const rows: [string, string | null | undefined][] = [
    ["Canal", channel],
    ["Campanha cadastrada", campaign],
    ["utm_source", touch.source],
    ["utm_medium", touch.medium],
    ["utm_campaign", touch.campaign],
    ["utm_content", touch.content],
    ["utm_term", touch.term],
  ];
  const filled = rows.filter(([, value]) => value);
  if (filled.length === 0) {
    return <p className="text-sm text-muted-foreground">Sem atribuição registrada.</p>;
  }
  return (
    <dl className="space-y-2 text-sm">
      {filled.map(([label, value]) => (
        <Row key={label} label={label}>
          <span className="break-all">{value}</span>
        </Row>
      ))}
    </dl>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}
