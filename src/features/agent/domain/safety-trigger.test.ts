import { describe, expect, test } from "vitest";
import { mentionsCrisisResources, shouldShowSafetyCard } from "./safety-trigger";

describe("mentionsCrisisResources", () => {
  test.each([
    "Ligue para o CVV, no 188.",
    "O SAMU atende no 192.",
    "procure o cvv.org.br",
    "Ligue 188 agora",
  ])("detecta %s", (text) => {
    expect(mentionsCrisisResources(text)).toBe(true);
  });

  test.each(["", "Vamos falar do seu tipo.", "Você tem 1880 pontos", "são 1920 passos", "R$ 1188"])(
    "ignora %s",
    (text) => {
      expect(mentionsCrisisResources(text)).toBe(false);
    },
  );
});

describe("shouldShowSafetyCard", () => {
  const user = (text: string) => ({ role: "user", parts: [{ type: "text", text }] });
  const assistant = (text: string) => ({ role: "assistant", parts: [{ type: "text", text }] });

  test("sem mensagens, não mostra", () => {
    expect(shouldShowSafetyCard([])).toBe(false);
  });

  test("conversa comum, não mostra", () => {
    expect(shouldShowSafetyCard([user("oi"), assistant("Olá! Como posso ajudar?")])).toBe(false);
  });

  test("parte data-crisis liga o card", () => {
    const crisis = {
      role: "assistant",
      parts: [{ type: "data-crisis" }, { type: "text", text: "texto" }],
    };
    expect(shouldShowSafetyCard([user("x"), crisis])).toBe(true);
  });

  test("resposta que cita o 188 liga o card", () => {
    expect(shouldShowSafetyCard([user("x"), assistant("Ligue para o 188.")])).toBe(true);
  });

  test("o 188 digitado pelo usuário não liga o card", () => {
    expect(shouldShowSafetyCard([user("o que é o 188?")])).toBe(false);
  });

  test("o card segue ligado depois de novas mensagens", () => {
    const crisis = { role: "assistant", parts: [{ type: "data-crisis" }] };
    const later = [user("a"), crisis, user("b"), assistant("Entendi."), user("c")];
    expect(shouldShowSafetyCard(later)).toBe(true);
  });
});
