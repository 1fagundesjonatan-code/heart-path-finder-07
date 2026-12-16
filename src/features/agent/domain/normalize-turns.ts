type Turn = { role: string };

/**
 * Ajusta o histórico à regra do Claude: a conversa começa numa mensagem do usuário e termina
 * nela (terminar no assistente é prefill, que o Opus 5.5 recusa com 400). Janelas deslizantes
 * podem começar numa resposta do agente; essas mensagens iniciais são descartadas.
 * Devolve `[]` quando a última mensagem não é do usuário: quem chama trata como erro de
 * contrato e nunca chama o modelo.
 */
export function normalizeTurns<T extends Turn>(turns: readonly T[]): T[] {
  const firstUser = turns.findIndex((turn) => turn.role === "user");
  if (firstUser === -1) return [];
  const trimmed = turns.slice(firstUser);
  return trimmed[trimmed.length - 1]?.role === "user" ? [...trimmed] : [];
}

type WithParts = { parts: readonly { type: string }[] };

/**
 * Tira os blocos de raciocínio de mensagens salvas antes de reenviá-las ao modelo: o Opus 5.5
 * liga cada bloco ao modelo e à conversa que o gerou, e a janela deslizante muda o prefixo a cada
 * turno. Mensagem que só tinha raciocínio some, para não virar mensagem vazia.
 */
export function stripReasoningParts<T extends WithParts>(messages: readonly T[]): T[] {
  return messages.flatMap((message) => {
    const parts = message.parts.filter((part) => part.type !== "reasoning");
    return parts.length === 0 ? [] : [{ ...message, parts }];
  });
}
