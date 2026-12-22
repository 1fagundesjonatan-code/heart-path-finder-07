// @vitest-environment jsdom
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { eraseDevice, hero, reminder, resultAccess, restartDialog, saveCard } from "../content";
import { buildResultSummary } from "../domain/result-summary";
import {
  RESULT_STORAGE_KEY,
  RESULT_TTL_MS,
  serializeStoredResult,
  type StoredResult,
} from "../domain/saved-result";
import { ATTEMPT_ID } from "../test-fixtures";

// Teste com 2 afirmações: o fluxo é o mesmo das 162, e cada caso termina em segundos.
vi.mock("@/data/enneagram", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/data/enneagram")>();
  return { ...original, questions: original.questions.slice(0, 2) };
});
// A capa e o rodapé usam <Link>, que exige o roteador montado; aqui basta um <a>.
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const original = await importOriginal<typeof import("@tanstack/react-router")>();
  const Link = ({ to, children }: { to?: string; children?: ReactNode }) => (
    <a href={to}>{children}</a>
  );
  return { ...original, Link };
});
vi.mock("../hooks/use-question-audio", () => ({
  useQuestionAudio: () => ({
    enabled: false,
    status: "idle",
    toggle: () => undefined,
    replay: () => undefined,
    play: () => undefined,
  }),
}));
const trackTestCompletedFn = vi.fn();
const saveResultFn = vi.fn();
vi.mock("../functions/save-result-fns", () => ({
  trackTestCompletedFn: (args: unknown) => trackTestCompletedFn(args),
  saveResultFn: (args: unknown) => saveResultFn(args),
}));

const { questions } = await import("@/data/enneagram");
const answers = Object.fromEntries(questions.map((q) => [q.id, 4]));
const NOW = Date.now();

async function loadApp(cardEnabled = true) {
  vi.stubEnv("VITE_ASSESSMENT_CARD_ENABLED", cardEnabled ? "true" : "false");
  vi.resetModules();
  const mod = await import("./enneagram-test");
  return mod.EnneagramTest;
}

function seed(result: StoredResult) {
  window.localStorage.setItem(RESULT_STORAGE_KEY, serializeStoredResult(result));
}
const unsaved = (skipped = false): StoredResult => ({
  attemptId: ATTEMPT_ID,
  expiresAt: NOW + RESULT_TTL_MS,
  saved: false,
  skipped,
  answers,
});
const saved = (): StoredResult => ({
  attemptId: ATTEMPT_ID,
  expiresAt: NOW + RESULT_TTL_MS,
  saved: true,
  summary: buildResultSummary(answers),
});
const storedJson = () => JSON.parse(window.localStorage.getItem(RESULT_STORAGE_KEY) ?? "null");

async function answerQuiz(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getAllByRole("button", { name: hero.startLabel })[0] as HTMLElement);
  await user.click(await screen.findByRole("button", { name: reminder.action }));
  for (let i = 0; i < questions.length; i += 1) {
    const option = await screen.findByRole("radio", { name: /^D,/ });
    await user.click(option);
  }
}

const showResultButton = () =>
  screen.getAllByRole("button", { name: resultAccess.continueLabel })[0] as HTMLElement;

beforeEach(() => {
  window.localStorage.clear();
  trackTestCompletedFn.mockReset().mockResolvedValue({ ok: true });
  saveResultFn.mockReset();
  vi.unstubAllEnvs();
});

describe("EnneagramTest com o cartão ligado", () => {
  it("begin/created: ao concluir, guarda a tentativa no aparelho, abre o cartão e conta a conclusão uma vez", async () => {
    const EnneagramTest = await loadApp();
    const user = userEvent.setup();
    render(<EnneagramTest />);
    await answerQuiz(user);

    expect(await screen.findByRole("heading", { name: saveCard.title })).toBeInTheDocument();
    const attempt = storedJson();
    expect(attempt).toMatchObject({ saved: false, skipped: false });
    expect(attempt.expiresAt).toBeGreaterThan(Date.now() + RESULT_TTL_MS - 60_000);
    await waitFor(() => expect(trackTestCompletedFn).toHaveBeenCalledTimes(1));
    expect(trackTestCompletedFn).toHaveBeenCalledWith({ data: { attemptId: attempt.attemptId } });
  });

  it("begin/não criado: recarregar com a tentativa guardada não conta a conclusão de novo", async () => {
    seed(unsaved());
    const EnneagramTest = await loadApp();
    const user = userEvent.setup();
    render(<EnneagramTest />);
    await user.click(showResultButton());

    expect(await screen.findByRole("heading", { name: saveCard.title })).toBeInTheDocument();
    expect(storedJson().attemptId).toBe(ATTEMPT_ID);
    expect(trackTestCompletedFn).not.toHaveBeenCalled();
  });

  it("falha ao contar a conclusão não bloqueia o cartão", async () => {
    trackTestCompletedFn.mockRejectedValue(new Error("rede"));
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const EnneagramTest = await loadApp();
    const user = userEvent.setup();
    render(<EnneagramTest />);
    await answerQuiz(user);
    expect(await screen.findByRole("heading", { name: saveCard.title })).toBeInTheDocument();
    spy.mockRestore();
  });

  it("M6: quem escolheu 'ver sem guardar' volta direto ao resultado, com a faixa para guardar", async () => {
    const EnneagramTest = await loadApp();
    const user = userEvent.setup();
    const first = render(<EnneagramTest />);
    await answerQuiz(user);
    await user.click(await screen.findByRole("button", { name: saveCard.actions.skip }));
    expect(
      await screen.findByRole("button", { name: saveCard.resultBanner.offerAction }),
    ).toBeVisible();
    expect(storedJson()).toMatchObject({ saved: false, skipped: true });
    first.unmount();

    render(<EnneagramTest />);
    await user.click(showResultButton());
    expect(await screen.findByText(saveCard.resultBanner.offer)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: saveCard.title })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: saveCard.resultBanner.offerAction }));
    expect(await screen.findByRole("heading", { name: saveCard.title })).toBeInTheDocument();
  });

  it("resultado já guardado reabre sem respostas no aparelho e mostra a faixa de guardado", async () => {
    seed(saved());
    const EnneagramTest = await loadApp();
    const user = userEvent.setup();
    render(<EnneagramTest />);
    await user.click(showResultButton());

    expect(await screen.findByText(saveCard.resultBanner.saved)).toBeInTheDocument();
    expect(window.localStorage.getItem(RESULT_STORAGE_KEY)).not.toContain("answers");
    expect(screen.queryByRole("heading", { name: saveCard.title })).not.toBeInTheDocument();
  });

  it("'Apagar deste aparelho' pede confirmação, limpa o aparelho e volta à capa", async () => {
    seed(saved());
    const EnneagramTest = await loadApp();
    const user = userEvent.setup();
    render(<EnneagramTest />);
    await user.click(showResultButton());
    await user.click(await screen.findByRole("button", { name: eraseDevice.action }));

    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(eraseDevice.saved)).toBeInTheDocument();
    expect(window.localStorage.getItem(RESULT_STORAGE_KEY)).not.toBeNull();
    await user.click(within(dialog).getByRole("button", { name: eraseDevice.confirm }));

    await waitFor(() => expect(window.localStorage.getItem(RESULT_STORAGE_KEY)).toBeNull());
    expect(screen.getAllByRole("button", { name: hero.startLabel }).length).toBeGreaterThan(0);
  });

  it("M2: refazer um resultado guardado diz 'só neste aparelho' e, ao ver sem guardar, avisa que o anterior vale", async () => {
    seed(saved());
    const EnneagramTest = await loadApp();
    const user = userEvent.setup();
    render(<EnneagramTest />);
    await user.click(showResultButton());
    await user.click(await screen.findByRole("button", { name: /Refazer o Mapa Inicial/ }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(restartDialog.saved)).toBeInTheDocument();
    expect(restartDialog.saved).toMatch(/só neste aparelho/);
    await user.click(within(dialog).getByRole("button", { name: "Refazer" }));

    await answerQuiz(user);
    expect(await screen.findByText(saveCard.actions.skipHelpPreviousSaved)).toBeInTheDocument();
  });
});

describe("EnneagramTest com o cartão desligado", () => {
  it("vai direto ao resultado e não guarda nem envia nada", async () => {
    const EnneagramTest = await loadApp(false);
    const user = userEvent.setup();
    render(<EnneagramTest />);
    await answerQuiz(user);

    expect(await screen.findByRole("heading", { name: /^Tipo \d/ })).toBeInTheDocument();
    expect(window.localStorage.getItem(RESULT_STORAGE_KEY)).toBeNull();
    expect(trackTestCompletedFn).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: eraseDevice.action })).not.toBeInTheDocument();
  });
});
