// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PENDING_VERIFICATION_LABEL } from "../domain/labels";

vi.mock("../functions/clients-fns", () => ({ getClientDetailFn: vi.fn() }));
vi.mock("@tanstack/react-router", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-router")>()),
  Link: ({ children }: { children?: React.ReactNode }) => <a href="/">{children}</a>,
}));

const { ConsentsCard } = await import("./client-detail");

const base = { granted: true, document_version: "v1", at: "2026-11-02T10:00:00Z" };

describe("ConsentsCard", () => {
  it("marca como pendente de verificação só o consentimento com verified_at nulo", () => {
    render(
      <ConsentsCard
        consents={[
          { ...base, consent_type: "marketing", verified_at: null },
          { ...base, consent_type: "ai_memory", verified_at: "2026-11-02T10:05:00Z" },
        ]}
      />,
    );
    const [marketing, aiMemory] = screen.getAllByRole("listitem");
    expect(within(marketing as HTMLElement).getByText(PENDING_VERIFICATION_LABEL)).toBeVisible();
    expect(within(aiMemory as HTMLElement).queryByText(PENDING_VERIFICATION_LABEL)).toBeNull();
  });

  it("sem consentimentos mostra o estado vazio", () => {
    render(<ConsentsCard consents={[]} />);
    expect(screen.getByText("Nenhum consentimento registrado.")).toBeInTheDocument();
  });
});
