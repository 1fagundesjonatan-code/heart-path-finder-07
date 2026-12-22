// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveCard } from "../content";
import { ATTEMPT_ID, completeAnswers } from "../test-fixtures";
import { SaveResultCard } from "./save-result-card";

const saveResultFn = vi.fn();
vi.mock("../functions/save-result-fns", () => ({
  saveResultFn: (args: unknown) => saveResultFn(args),
}));

const NEW_ATTEMPT_ID = "9b2c4e6a-1d3f-4a5b-8c7d-0e1f2a3b4c5d";
const answers = completeAnswers(3, { 4: 5 });
const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

type Overrides = Partial<Parameters<typeof SaveResultCard>[0]>;

function setup(overrides: Overrides = {}) {
  const props = {
    attemptId: ATTEMPT_ID,
    answers,
    allowSkip: true,
    onSaved: vi.fn(),
    onSkip: vi.fn(),
    onRotateAttempt: vi.fn(() => NEW_ATTEMPT_ID as string | null),
    ...overrides,
  };
  const user = userEvent.setup();
  render(<SaveResultCard {...props} />);
  return { user, props };
}

async function fillContact(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(saveCard.fields.fullName.label), "Ana");
  await user.type(screen.getByLabelText(saveCard.fields.email.label), "ana@example.com");
  await user.type(screen.getByLabelText(saveCard.fields.phone.label), "11912345678");
}

const checkbox = (name: RegExp) => screen.getByRole("checkbox", { name });
const submitButton = () => screen.getByRole("button", { name: /Guardar e ver|Tentar de novo/ });

async function fillRequired(user: ReturnType<typeof userEvent.setup>) {
  await fillContact(user);
  await user.click(checkbox(/Li e aceito/));
  await user.click(checkbox(/Autorizo o The Self Map/));
}

beforeEach(() => {
  saveResultFn.mockReset();
  consoleError.mockClear();
});

describe("SaveResultCard", () => {
  it("leva o foco ao título ao abrir", () => {
    setup();
    expect(screen.getByRole("heading", { level: 1, name: saveCard.title })).toHaveFocus();
  });

  it("envio vazio mostra os erros com role=alert e leva o foco ao primeiro campo", async () => {
    const { user } = setup();
    await user.click(submitButton());
    const alerts = await screen.findAllByRole("alert");
    const texts = alerts.map((a) => a.textContent);
    expect(texts).toContain(saveCard.errors.fullNameEmpty);
    expect(texts).toContain(saveCard.errors.termsRequired);
    expect(texts).toContain(saveCard.errors.storageRequired);
    expect(screen.getByLabelText(saveCard.fields.fullName.label)).toHaveFocus();
    expect(screen.getByLabelText(saveCard.fields.fullName.label)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(saveResultFn).not.toHaveBeenCalled();
  });

  it("envia só as respostas e avisa o pai quando o servidor confirma", async () => {
    saveResultFn.mockResolvedValue({ ok: true });
    const { user, props } = setup();
    await fillRequired(user);
    await user.click(submitButton());
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    const { data } = saveResultFn.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(data).toMatchObject({
      attemptId: ATTEMPT_ID,
      phone: "(11) 91234-5678",
      consents: { terms: true, assessmentStorage: true, aiMemory: false, marketing: false },
    });
    expect(data).not.toHaveProperty("scores");
  });

  it("resposta de erro do servidor aparece em role=alert e o botão vira 'Tentar de novo'", async () => {
    saveResultFn.mockResolvedValue({
      ok: false,
      reason: "invalid",
      message: saveCard.alerts.invalid,
    });
    const { user, props } = setup();
    await fillRequired(user);
    await user.click(submitButton());
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(saveCard.alerts.invalid);
    expect(screen.getByRole("button", { name: saveCard.actions.retry })).toBeInTheDocument();
    expect(props.onSaved).not.toHaveBeenCalled();
  });

  it("queda de rede mostra o aviso de conexão, sem dado pessoal no log, e permite reenviar", async () => {
    saveResultFn.mockRejectedValueOnce(new Error("fetch failed ana@example.com"));
    saveResultFn.mockResolvedValueOnce({ ok: true });
    const { user, props } = setup();
    await fillRequired(user);
    await user.click(submitButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(saveCard.alerts.network);
    expect(JSON.stringify(consoleError.mock.calls)).not.toContain("ana@example.com");
    await user.click(screen.getByRole("button", { name: saveCard.actions.retry }));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(saveResultFn.mock.calls[1]?.[0]).toMatchObject({ data: { attemptId: ATTEMPT_ID } });
  });

  it("reenvio com outro consentimento vai com uma tentativa nova", async () => {
    saveResultFn.mockRejectedValueOnce(new Error("timeout"));
    saveResultFn.mockResolvedValueOnce({ ok: true });
    const { user, props } = setup();
    await fillRequired(user);
    await user.click(submitButton());
    await screen.findByRole("alert");
    await user.click(checkbox(/Quero receber novidades/));
    await user.click(screen.getByRole("button", { name: saveCard.actions.retry }));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalledTimes(1));
    expect(props.onRotateAttempt).toHaveBeenCalledTimes(1);
    expect(saveResultFn.mock.calls[1]?.[0]).toMatchObject({
      data: { attemptId: NEW_ATTEMPT_ID, consents: { marketing: true } },
    });
  });

  it("reenvio com o mesmo consentimento mantém a tentativa", async () => {
    saveResultFn.mockRejectedValueOnce(new Error("timeout"));
    saveResultFn.mockResolvedValueOnce({ ok: true });
    const { user, props } = setup();
    await fillRequired(user);
    await user.click(submitButton());
    await screen.findByRole("alert");
    await user.click(screen.getByRole("button", { name: saveCard.actions.retry }));
    await waitFor(() => expect(props.onSaved).toHaveBeenCalled());
    expect(props.onRotateAttempt).not.toHaveBeenCalled();
  });

  it("'ver sem guardar' chama onSkip e avisa que o resultado guardado antes continua valendo", async () => {
    const { user, props } = setup({ previousSaved: true });
    expect(screen.getByText(saveCard.actions.skipHelpPreviousSaved)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: saveCard.actions.skip }));
    expect(props.onSkip).toHaveBeenCalledTimes(1);
  });

  it("sem resultado guardado antes, mostra o texto padrão e sem onSkip o botão some", () => {
    setup({ allowSkip: false });
    expect(screen.queryByRole("button", { name: saveCard.actions.skip })).not.toBeInTheDocument();
    expect(screen.queryByText(saveCard.actions.skipHelp)).not.toBeInTheDocument();
  });
});
