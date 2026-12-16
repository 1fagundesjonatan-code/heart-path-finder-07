import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bot, BotOff } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { NoPermission } from "@/features/admin-shell/components/no-permission";
import { PageHeader } from "@/features/admin-shell/components/page-header";
import { canAccessModule, getModule } from "@/features/admin-shell/modules";
import { AgentSettingsCard } from "@/features/agent/components/whatsapp/agent-settings-card";
import { formatPhone } from "@/features/agent/components/whatsapp/allowlist";
import { WHATSAPP_STATUS_KEY } from "@/features/agent/components/whatsapp/queries";
import type { WhatsappStatus } from "@/features/agent/components/whatsapp/whatsapp-types";
import { getWhatsappStatusFn } from "@/features/agent/functions/whatsapp-fns";
import { DEFAULT_TEXT_MODEL_ID, TEXT_MODEL_LABELS } from "@/integrations/ai/models";
import { hasAnyRole } from "@/shared/roles";

export const Route = createFileRoute("/admin/mentor-ia")({
  head: () => ({ meta: [{ title: "Mentor IA | THE SELF MAP" }] }),
  component: MentorIaPage,
});

function MentorIaPage() {
  const { auth } = Route.useRouteContext();
  const roles = auth.status === "authenticated" ? auth.roles : [];
  const status = useQuery({ queryKey: WHATSAPP_STATUS_KEY, queryFn: () => getWhatsappStatusFn() });
  if (!canAccessModule(roles, getModule("mentor-ia"))) return <NoPermission />;

  const isAdmin = hasAnyRole(roles, ["admin"]);
  const connection = status.data ?? null;

  return (
    <>
      <PageHeader
        title="Mentor IA"
        description="Ligue ou desligue o agente que responde no WhatsApp do The Self Map e escolha quem pode falar com ele."
      />
      <div className="mx-auto max-w-3xl space-y-6 px-6 py-8 md:px-10">
        {status.isPending && <Skeleton className="h-24 w-full" />}
        {status.isError && (
          <p role="alert" className="rounded-md border border-destructive/40 p-4 text-sm">
            Não foi possível carregar o estado do agente. Atualize a página.
          </p>
        )}
        {status.isSuccess && connection && <AgentStatusCard connection={connection} />}
        {status.isSuccess && !connection && <NoConnection />}
        {isAdmin && connection && (
          <AgentSettingsCard
            key={JSON.stringify([connection.agentEnabled, connection.allowlist, connection.status])}
            status={connection}
          />
        )}
        {!isAdmin && connection && (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
            Somente administradores ligam ou desligam o agente.
          </p>
        )}
        <p className="text-sm text-muted-foreground">
          O Mentor IA completo (memória, áudio, tarefas) está em desenvolvimento — Fase 3.
        </p>
      </div>
    </>
  );
}

function AgentStatusCard({ connection }: { connection: WhatsappStatus }) {
  const isOn = connection.agentEnabled && connection.status === "connected";
  const Icon = isOn ? Bot : BotOff;
  return (
    <section
      aria-label="Estado do agente"
      className={`flex items-center gap-4 rounded-md border p-5 ${isOn ? "border-primary/40 bg-primary/5" : "bg-muted/40"}`}
    >
      <Icon
        className={`size-8 shrink-0 ${isOn ? "text-primary" : "text-muted-foreground"}`}
        aria-hidden="true"
      />
      <div className="min-w-0" role="status">
        <p className="font-serif text-xl">{isOn ? "Agente ligado" : "Agente desligado"}</p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {connection.displayPhoneNumber
            ? `WhatsApp ${formatPhone(connection.displayPhoneNumber)}`
            : "WhatsApp sem número informado"}
          {" · "}
          {TEXT_MODEL_LABELS[DEFAULT_TEXT_MODEL_ID]}
        </p>
        {connection.status !== "connected" && (
          <p className="mt-1 text-sm text-destructive">
            A conexão com o WhatsApp não está ativa.{" "}
            <Link
              to="/admin/the-self-ai"
              search={{ tab: "whatsapp" }}
              className="inline-flex min-h-11 items-center underline"
            >
              Ver conexão
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}

function NoConnection() {
  return (
    <section className="rounded-md border border-dashed p-6 text-center">
      <p className="font-serif text-lg">Agente desligado</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Não há WhatsApp conectado. Conecte o número para poder ligar o agente.
      </p>
      <Link
        to="/admin/the-self-ai"
        search={{ tab: "whatsapp" }}
        className="mt-3 inline-flex min-h-11 items-center text-sm underline"
      >
        Ir para Treinamento do agente → WhatsApp
      </Link>
    </section>
  );
}
