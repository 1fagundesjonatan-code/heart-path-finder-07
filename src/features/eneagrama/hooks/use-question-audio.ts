import { useCallback, useEffect, useRef, useState } from "react";
import {
  questionAudioUrl,
  readVoicePreference,
  writeVoicePreference,
} from "../domain/question-audio";

export type AudioStatus = "idle" | "playing" | "blocked" | "missing";

type Options = {
  /** Só toca enquanto o teste está na fase de perguntas. */
  active: boolean;
  questionId: number | undefined;
  nextQuestionId: number | undefined;
};

function statusFromPlayError(error: unknown): AudioStatus {
  if (!(error instanceof DOMException)) return "idle";
  if (error.name === "NotAllowedError") return "blocked";
  if (error.name === "NotSupportedError") return "missing";
  return "idle";
}

/**
 * Leitura em voz da afirmação atual. Um único HTMLAudioElement é reutilizado:
 * trocar de pergunta para o áudio anterior antes de tocar o novo.
 */
export function useQuestionAudio({ active, questionId, nextQuestionId }: Options) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playingIdRef = useRef<number | undefined>(undefined);
  const requestRef = useRef(0);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [status, setStatus] = useState<AudioStatus>("idle");

  useEffect(() => {
    setEnabled(readVoicePreference());
  }, []);

  const getAudio = useCallback((): HTMLAudioElement => {
    if (audioRef.current) return audioRef.current;
    const element = new Audio();
    element.preload = "auto";
    element.addEventListener("ended", () => setStatus("idle"));
    element.addEventListener("error", () => {
      if (!element.getAttribute("src")) return;
      // Só 404/formato inválido vira "sem áudio"; falha de rede é transitória e permite nova tentativa.
      setStatus(
        element.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED ? "missing" : "idle",
      );
    });
    audioRef.current = element;
    return element;
  }, []);

  const stop = useCallback(() => {
    requestRef.current += 1;
    playingIdRef.current = undefined;
    const element = audioRef.current;
    if (element) {
      element.pause();
      element.currentTime = 0;
    }
    setStatus("idle");
  }, []);

  const play = useCallback(
    (id: number, { force = false }: { force?: boolean } = {}) => {
      const element = getAudio();
      if (!force && playingIdRef.current === id && !element.paused) return;
      const request = ++requestRef.current;
      element.pause();
      const url = questionAudioUrl(id);
      if (!element.src.endsWith(url) || element.error) element.src = url;
      element.currentTime = 0;
      playingIdRef.current = id;
      setStatus("playing");
      element.play().catch((error: unknown) => {
        if (request !== requestRef.current) return;
        playingIdRef.current = undefined;
        setStatus(statusFromPlayError(error));
      });
    },
    [getAudio],
  );

  useEffect(() => {
    if (!active || !enabled || questionId === undefined) {
      stop();
      return;
    }
    play(questionId);
  }, [active, enabled, questionId, play, stop]);

  useEffect(() => {
    if (!active || !enabled || nextQuestionId === undefined) return;
    const preload = preloadRef.current ?? new Audio();
    preload.preload = "auto";
    preload.src = questionAudioUrl(nextQuestionId);
    preloadRef.current = preload;
  }, [active, enabled, nextQuestionId]);

  useEffect(
    () => () => {
      requestRef.current += 1;
      for (const element of [audioRef.current, preloadRef.current]) {
        if (!element) continue;
        element.pause();
        element.removeAttribute("src");
        element.load();
      }
      audioRef.current = null;
      preloadRef.current = null;
    },
    [],
  );

  const toggle = useCallback(() => {
    const next = !enabled;
    writeVoicePreference(next);
    setEnabled(next);
    // Religar no meio do teste: o clique é o gesto que o iOS exige, então toca aqui e não só no efeito.
    if (next && active && questionId !== undefined) play(questionId);
  }, [active, enabled, play, questionId]);

  const replay = useCallback(() => {
    if (questionId !== undefined) play(questionId, { force: true });
  }, [play, questionId]);

  return { enabled, status, toggle, replay, play };
}
