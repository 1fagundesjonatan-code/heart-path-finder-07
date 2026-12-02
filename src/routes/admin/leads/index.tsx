import { createFileRoute } from "@tanstack/react-router";
import { NoPermission } from "@/features/admin-shell/components/no-permission";
import { PageHeader } from "@/features/admin-shell/components/page-header";
import { canAccessModule, getModule } from "@/features/admin-shell/modules";
import { LeadsList } from "@/features/leads/components/leads-list";

export const Route = createFileRoute("/admin/leads/")({
  head: () => ({ meta: [{ title: "Leads | THE SELF MAP" }] }),
  component: LeadsPage,
});

function LeadsPage() {
  const { auth } = Route.useRouteContext();
  const roles = auth.status === "authenticated" ? auth.roles : [];
  if (!canAccessModule(roles, getModule("leads"))) return <NoPermission />;

  return (
    <>
      <PageHeader
        title="Leads"
        description="Lista de espera e demais contatos do CRM, com origem, UTM e consentimento de marketing."
      />
      <div className="px-6 py-8 md:px-10">
        <LeadsList />
      </div>
    </>
  );
}
