import type { Question } from "@/data/enneagram";

export const AUDIO_BASE_PATH = "/audio/eneagrama";
export const VOICE_PREFERENCE_KEY = "eneagrama:voz-ligada";

/** Caminho público do áudio da afirmação (public/audio/eneagrama/<id>.m4a). */
export function questionAudioUrl(questionId: number): string {
  return `${AUDIO_BASE_PATH}/${questionId}.m4a`;
}

/** Id da pergunta seguinte na ordem do teste, ou undefined na última/inexistente. */
export function nextQuestionId(
  ordered: readonly Pick<Question, "id">[],
  index: number,
): number | undefined {
  return ordered[index + 1]?.id;
}

/** Leitura ligada por padrão: só um "off" explícito desliga. */
export function parseVoicePreference(raw: string | null): boolean {
  return raw !== "off";
}

export function serializeVoicePreference(enabled: boolean): string {
  return enabled ? "on" : "off";
}

export function readVoicePreference(): boolean {
  try {
    return parseVoicePreference(window.localStorage.getItem(VOICE_PREFERENCE_KEY));
  } catch {
    return true;
  }
}

export function writeVoicePreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(VOICE_PREFERENCE_KEY, serializeVoicePreference(enabled));
  } catch {
    // Armazenamento indisponível (modo privado/cota): a escolha vale só nesta sessão.
  }
}
