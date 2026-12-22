import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, legalHead, loadLegalDoc } from "@/features/legal";

export const Route = createFileRoute("/privacidade")({
  head: () => legalHead("privacy"),
  loader: () => loadLegalDoc("privacy"),
  component: Page,
});

function Page() {
  return <LegalPage docKey="privacy" doc={Route.useLoaderData()} />;
}
