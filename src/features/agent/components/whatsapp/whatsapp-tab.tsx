import { useQuery } from "@tanstack/react-query";
import { getWhatsappStatusFn } from "../../functions/whatsapp-fns";
import { AgentSettingsCard } from "./agent-settings-card";
import { ConnectionCard } from "./connection-card";
import { Inbox } from "./inbox";
import { WHATSAPP_STATUS_KEY } from "./queries";

function AdminOnly({ title }: { title: string }) {
  return (
    <section className="rounded-md border border-dashed p-6 text-center">
      <p className="font-serif text-lg">{title}</p>
      <p className="mt-1 text-sm text-muted-foreground">Somente administradores.</p>
    </section>
  );
}

export function WhatsappTab({ isAdmin }: { isAdmin: boolean }) {
  const status = useQuery({ queryKey: WHATSAPP_STATUS_KEY, queryFn: () => getWhatsappStatusFn() });
  const connection = status.data ?? null;

  return (
    <div className="space-y-6">
      <ConnectionCard isAdmin={isAdmin} />
      {!isAdmin && (
        <>
          <AdminOnly title="Agente no WhatsApp" />
          <AdminOnly title="Conversas" />
        </>
      )}
      {isAdmin && connection && (
        <AgentSettingsCard
          key={JSON.stringify([connection.agentEnabled, connection.allowlist, connection.status])}
          status={connection}
        />
      )}
      {isAdmin && status.isSuccess && !connection && (
        <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
          Conecte o WhatsApp acima para configurar o agente e ver as conversas.
        </p>
      )}
      {isAdmin && connection && <Inbox />}
    </div>
  );
}
