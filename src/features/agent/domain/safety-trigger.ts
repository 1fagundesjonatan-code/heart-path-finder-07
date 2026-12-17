// Resposta do modelo que cita os serviços de apoio: o piso do prompt o fez acolher mesmo sem a
// detecção por regex ter pego a mensagem. Falso positivo (citar o CVV em outro contexto) é aceito.
const RESOURCE_PATTERNS: readonly RegExp[] = [/\bcvv\b/, /\bsamu\b/, /\b188\b/, /\b192\b/];

function normalize(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

export function mentionsCrisisResources(text: string): boolean {
  const normalized = normalize(text);
  return RESOURCE_PATTERNS.some((pattern) => pattern.test(normalized));
}

type MessageLike = {
  role: string;
  parts: readonly { type: string; text?: unknown }[];
};

/**
 * O card 188/192 aparece quando o piso foi acionado: protocolo de crise na conversa (parte
 * `data-crisis`) ou resposta do assistente que cita os serviços de apoio. Depois de aparecer
 * fica, porque a conversa inteira é derivada (novas mensagens não o tiram).
 */
export function shouldShowSafetyCard(messages: readonly MessageLike[]): boolean {
  return messages.some((message) => {
    if (message.parts.some((part) => part.type === "data-crisis")) return true;
    if (message.role !== "assistant") return false;
    return message.parts.some(
      (part) =>
        part.type === "text" && typeof part.text === "string" && mentionsCrisisResources(part.text),
    );
  });
}
