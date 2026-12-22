import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, legalHead, loadLegalDoc } from "@/features/legal";

export const Route = createFileRoute("/termos")({
  head: () => legalHead("terms"),
  loader: () => loadLegalDoc("terms"),
  component: Page,
});

function Page() {
  return <LegalPage docKey="terms" doc={Route.useLoaderData()} />;
}
