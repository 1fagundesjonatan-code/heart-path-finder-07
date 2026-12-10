import { describe, expect, test } from "vitest";
import { normalizeTurns, stripReasoningParts } from "./normalize-turns";

const user = (content: string) => ({ role: "user", content });
const assistant = (content: string) => ({ role: "assistant", content });

describe("normalizeTurns", () => {
  test("descarta respostas do agente no começo da janela", () => {
    expect(
      normalizeTurns([assistant("a"), assistant("b"), user("c"), assistant("d"), user("e")]),
    ).toEqual([user("c"), assistant("d"), user("e")]);
  });

  test("devolve [] quando a última mensagem é do assistente (seria prefill)", () => {
    expect(normalizeTurns([user("a"), assistant("b")])).toEqual([]);
  });

  test("devolve [] para lista vazia", () => {
    expect(normalizeTurns([])).toEqual([]);
  });

  test("devolve [] quando não há nenhuma mensagem do usuário", () => {
    expect(normalizeTurns([assistant("a")])).toEqual([]);
  });

  test("só mensagens do usuário passam intactas", () => {
    const turns = [user("a"), user("b")];
    expect(normalizeTurns(turns)).toEqual(turns);
  });

  test("não muda a lista de entrada", () => {
    const turns = [assistant("a"), user("b")];
    normalizeTurns(turns);
    expect(turns).toHaveLength(2);
  });
});

describe("stripReasoningParts", () => {
  test("remove blocos de raciocínio e mantém o resto", () => {
    const result = stripReasoningParts([
      {
        id: "1",
        parts: [
          { type: "reasoning", text: "pensando" },
          { type: "text", text: "oi" },
        ],
      },
    ]);
    expect(result).toEqual([{ id: "1", parts: [{ type: "text", text: "oi" }] }]);
  });

  test("descarta a mensagem que só tinha raciocínio", () => {
    expect(stripReasoningParts([{ id: "1", parts: [{ type: "reasoning", text: "x" }] }])).toEqual(
      [],
    );
  });

  test("lista vazia continua vazia", () => {
    expect(stripReasoningParts([])).toEqual([]);
  });
});
