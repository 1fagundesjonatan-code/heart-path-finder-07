import { useCallback, useRef, useState } from "react";
import { readUtm } from "@/lib/utm";
import { saveCard } from "../content";
import type { Answers } from "../domain/scoring";
import { saveResultFn } from "../functions/save-result-fns";
import type { SaveCardFormValues } from "../schemas";

const SAVE_TIMEOUT_MS = 20_000;

type Options = {
  attemptId: string;
  answers: Answers;
  onSaved: () => void;
  /** Gera uma tentativa nova (UUID novo) e devolve o id; null se não for possível. */
  onRotateAttempt: () => string | null;
};

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

function consentKey(values: SaveCardFormValues): string {
  return [values.terms, values.assessmentStorage, values.aiMemory, values.marketing].join(",");
}

/**
 * Envio do cartão. Um envio por vez; falha de rede mantém o resultado no aparelho e permite
 * reenviar. O banco trata a mesma tentativa como idempotente (ignora o que mudou): por isso, se o
 * reenvio traz outro consentimento, vai com uma tentativa nova, para valer o que a pessoa marcou.
 */
export function useSaveSubmit({ attemptId, answers, onSaved, onRotateAttempt }: Options) {
  const startedAt = useRef(Date.now());
  const inFlight = useRef(false);
  const lastConsent = useRef<string | null>(null);
  const [alertMessage, setAlertMessage] = useState<string | null>(null);

  const submit = useCallback(
    async (values: SaveCardFormValues) => {
      if (inFlight.current) return;
      if (!values.terms || !values.assessmentStorage) return;
      inFlight.current = true;
      setAlertMessage(null);

      const key = consentKey(values);
      const changed = lastConsent.current !== null && lastConsent.current !== key;
      const id = (changed ? onRotateAttempt() : null) ?? attemptId;
      lastConsent.current = key;

      try {
        const result = await withTimeout(
          saveResultFn({
            data: {
              attemptId: id,
              answers,
              fullName: values.fullName,
              email: values.email,
              phone: values.phone,
              consents: {
                terms: values.terms,
                assessmentStorage: values.assessmentStorage,
                aiMemory: values.aiMemory,
                marketing: values.marketing,
              },
              utm: readUtm(),
              website: values.website,
              cardFilledInMs: Date.now() - startedAt.current,
            },
          }),
          SAVE_TIMEOUT_MS,
        );
        if (result.ok) onSaved();
        else setAlertMessage(result.message);
      } catch (error) {
        console.error("saveResult: envio falhou", error instanceof Error ? error.name : "unknown");
        setAlertMessage(saveCard.alerts.network);
      } finally {
        inFlight.current = false;
      }
    },
    [attemptId, answers, onSaved, onRotateAttempt],
  );

  return { submit, alertMessage };
}
