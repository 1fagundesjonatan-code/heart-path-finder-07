import { z } from "zod";
import { normalizeTurns } from "@/features/agent/domain/normalize-turns";
import { voicePlatformSchema } from "./voice-call-records";

/**
 * Corpo de POST /api/voice/session. Não há `enneagramType`: o tipo vem só do servidor (resultado
 * do teste). Campos desconhecidos são descartados pelo zod, então um tipo vindo do app é ignorado.
 */
/** O nome entra no prompt: caracteres de controle e quebras de linha (que abririam uma "nova instrução") saem. */
export function stripControlChars(value: string): string {
  return value.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, "").trim();
}

export const sessionRequestSchema = z.object({
  firstName: z.string().max(60).transform(stripControlChars).pipe(z.string().min(1)),
  phone: z.string().regex(/^\d{10,15}$/),
  platform: voicePlatformSchema.optional(),
  /**
   * A pessoa aceitou a gravação da transcrição (tela de consentimento do app). Ausente ou `false`: a
   * ligação funciona igual, mas o conteúdo não é gravado e a memória de ligações passadas não é carregada.
   */
  consent: z.boolean().default(false),
  /** Versão do texto de aceite que a tela mostrou (ex.: "2026-12-21"). Sem ela o consentimento não vale. */
  consentVersion: z
    .string()
    .regex(/^[\w.-]{1,40}$/)
    .optional(),
});

/**
 * Versão do aceite que vale para gravar a transcrição, ou `null` (sem consentimento). Consentir sem
 * dizer a versão do texto aceito não é registrável (o banco exige a versão), então vira "sem consentimento".
 */
export function resolveConsentVersion(
  input: Pick<z.infer<typeof sessionRequestSchema>, "consent" | "consentVersion">,
): string | null {
  return input.consent ? (input.consentVersion ?? null) : null;
}

export type VoiceTurn = { role: "user" | "assistant"; content: string };

/**
 * Quem está na ligação. `key` identifica a pessoa entre ligações (hoje o telefone). O tipo do
 * Eneagrama não vem do app: o servidor o busca no resultado do teste (`voice_caller_assessment`).
 */
export type VoiceCaller = { key: string; firstName: string };

/** Formato do transcript que o Speech Engine manda a cada turno (a ligação inteira até agora). */
export type SpeechTranscript = readonly { role: "user" | "agent"; content: string }[];

/** Quantos turnos de ligações anteriores voltam para o modelo como memória. */
export const MEMORY_TURN_LIMIT = 40;

/**
 * Quantos turnos da ligação ATUAL voltam para o modelo (a janela desliza). Fala é curta (~40 tokens
 * por turno), então 40 turnos (~20 trocas) custam poucos milhares de tokens, e o teto de 30 min limita
 * o resto: o custo e a latência do turno deixam de crescer com a duração da ligação.
 */
export const CALL_TURN_WINDOW = 40;

/** Sinal que o app manda ao conectar: o Speech Engine só deixa o servidor falar em resposta a um turno. */
export const CALL_START_SIGNAL = "[inicio-da-ligacao]";

/** True quando o turno atual é só o sinal de início: hora da saudação, sem chamar o modelo. */
export function isCallStart(transcript: SpeechTranscript): boolean {
  const userTurns = transcript.filter((message) => message.role === "user");
  return userTurns.length === 1 && userTurns[0]?.content.trim() === CALL_START_SIGNAL;
}

export function transcriptToTurns(transcript: SpeechTranscript): VoiceTurn[] {
  return transcript.flatMap((message): VoiceTurn[] => {
    const content = message.content.trim();
    if (!content || content === CALL_START_SIGNAL) return [];
    return [{ role: message.role === "agent" ? "assistant" : "user", content }];
  });
}

/** Quantas falas da pessoa a transcrição tem (inclusive o sinal de início): identifica o turno a que uma resposta pertence. */
export function countUserTurns(transcript: SpeechTranscript): number {
  return transcript.filter((message) => message.role === "user").length;
}

/** O que o servidor de fato enviou ao Speech Engine em resposta à fala de ordem `userOrdinal` (a n-ésima da pessoa). */
export type SentReply = { userOrdinal: number; text: string };

/**
 * Transcrição final da ligação. O Speech Engine manda a transcrição ANTES de cada resposta, então a
 * última do Guia nunca vem nela; o servidor sabe o que enviou. Acrescenta essa resposta só quando ela é
 * do último turno da pessoa e a transcrição ainda não tem fala do Guia depois dele (sem duplicar).
 */
export function withFinalReply(
  transcript: SpeechTranscript,
  reply: SentReply | null,
): SpeechTranscript {
  const text = reply?.text.trim();
  if (!reply || !text || reply.userOrdinal !== countUserTurns(transcript)) return transcript;
  if (transcript.at(-1)?.role !== "user") return transcript;
  return [...transcript, { role: "agent", content: text }];
}

/**
 * Histórico que vai ao modelo: o fim das ligações anteriores (memória) seguido do fim da ligação
 * atual (janela de `callWindow` turnos), ajustado à regra do Claude (começa e termina no usuário).
 * `[]` quando não há fala nova da pessoa.
 */
export function buildModelTurns(
  memory: readonly VoiceTurn[],
  transcript: SpeechTranscript,
  limit: number = MEMORY_TURN_LIMIT,
  callWindow: number = CALL_TURN_WINDOW,
): VoiceTurn[] {
  return normalizeTurns([
    ...memory.slice(-limit),
    ...transcriptToTurns(transcript).slice(-callWindow),
  ]);
}

/**
 * Saudação de abertura: a ligação já começa com o Mentor falando o nome da pessoa. Só diz que a
 * pessoa concluiu o mapa quando há resultado de teste; sem ele, já pergunta pelo teste.
 */
export function greetingFor(
  caller: VoiceCaller,
  isReturning: boolean,
  enneagramType: number | null,
): string {
  if (isReturning) {
    return `Oi, ${caller.firstName}, que bom te ouvir de novo. Como você está desde a nossa última conversa?`;
  }
  if (enneagramType !== null) {
    return `Oi, ${caller.firstName}, aqui é o seu Guia do The Self Map. Que bom que você concluiu o seu mapa. Como você está se sentindo com o resultado?`;
  }
  return `Oi, ${caller.firstName}, aqui é o seu Guia do The Self Map. Antes da gente começar: você já fez o teste do Eneagrama? Se fez, qual foi o seu tipo?`;
}
