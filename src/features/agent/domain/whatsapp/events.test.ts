import { describe, expect, test } from "vitest";
import { shouldAdvanceStatus } from "./events";

describe("shouldAdvanceStatus", () => {
  test("avança na ordem sent, delivered, read", () => {
    expect(shouldAdvanceStatus("sent", "delivered")).toBe(true);
    expect(shouldAdvanceStatus("delivered", "read")).toBe(true);
  });
  test("não retrocede nem repete", () => {
    expect(shouldAdvanceStatus("read", "delivered")).toBe(false);
    expect(shouldAdvanceStatus("sent", "sent")).toBe(false);
  });
  test("failed vale exceto se já falhou; status de mensagem recebida é ignorado", () => {
    expect(shouldAdvanceStatus("sent", "failed")).toBe(true);
    expect(shouldAdvanceStatus("failed", "failed")).toBe(false);
    expect(shouldAdvanceStatus("received", "read")).toBe(false);
  });
});
