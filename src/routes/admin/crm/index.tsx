import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { NoPermission } from "@/features/admin-shell/components/no-permission";
import { PageHeader } from "@/features/admin-shell/components/page-header";
import { canAccessModule, getModule } from "@/features/admin-shell/modules";
import { CrmBoard } from "@/features/crm/components/crm-board";
import { leadIdSchema } from "@/features/crm/schemas";

export const Route = createFileRoute("/admin/crm/")({
  validateSearch: (search: Record<string, unknown>): { lead?: string } => {
    const parsed = leadIdSchema.safeParse({ id: search.lead });
    return parsed.success ? { lead: parsed.data.id } : {};
  },
  head: () => ({ meta: [{ title: "CRM | THE SELF MAP" }] }),
  component: CrmPage,
});

function CrmPage() {
  const { lead } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { auth } = Route.useRouteContext();
  const roles = auth.status === "authenticated" ? auth.roles : [];
  if (!canAccessModule(roles, getModule("crm"))) return <NoPermission />;

  return (
    <>
      <PageHeader
        title="CRM"
        description="Leads do WhatsApp por etapa, com a conversa e o profissional atribuído."
      />
      <div className="px-4 py-6 md:px-10 md:py-8">
        <CrmBoard
          selectedLeadId={lead ?? null}
          onSelect={(id) => void navigate({ search: id ? { lead: id } : {} })}
        />
      </div>
    </>
  );
}
