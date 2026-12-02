import { describe, expect, test } from "vitest";
import { isOptIn, isOptOut } from "./opt-out";

describe("isOptOut", () => {
  test.each([
    "SAIR",
    "sair",
    " Sair. ",
    "PARAR",
    "Parar!",
    "\nsair\n",
    "sáir",
    "SAIR 😀".replace(" 😀", ""),
  ])("aciona com %j", (text) => {
    expect(isOptOut(text)).toBe(true);
  });

  test.each(["não quero sair de casa", "sair daqui", "pararam", "", "   ", "sair e voltar", "😀"])(
    "não aciona com %j",
    (text) => {
      expect(isOptOut(text)).toBe(false);
    },
  );
});

describe("isOptIn", () => {
  test("voltar com caixa, espaços e pontuação", () => {
    expect(isOptIn(" VOLTAR! ")).toBe(true);
    expect(isOptIn("quero voltar")).toBe(false);
    expect(isOptIn("sair")).toBe(false);
  });
});
