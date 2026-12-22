import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Form } from "@/components/ui/form";
import { formatBrPhoneInput } from "@/lib/phone";
import { saveCard } from "../content";
import type { Answers } from "../domain/scoring";
import { useSaveSubmit } from "../hooks/use-save-submit";
import { saveCardFormSchema, type SaveCardFormValues } from "../schemas";
import { OptionalConsents, RequiredConsents } from "./consent-groups";
import { NonDiagnosticNotice } from "./non-diagnostic-notice";
import { SaveCardActions } from "./save-card-actions";
import { SaveCardIntro } from "./save-card-intro";
import { SECTION_LABEL_CLASS } from "./save-card-styles";
import { TextField } from "./text-field";

const SLOW_AFTER_MS = 8_000;

const DEFAULT_VALUES: SaveCardFormValues = {
  fullName: "",
  email: "",
  phone: "",
  terms: false,
  assessmentStorage: false,
  aiMemory: false,
  marketing: false,
  website: "",
};

type Props = {
  attemptId: string;
  answers: Answers;
  /** Mostra "Ver meu resultado sem guardar" (nível C). */
  allowSkip: boolean;
  /** Já existe um resultado guardado antes (a pessoa refez o teste). */
  previousSaved?: boolean;
  onSaved: () => void;
  onSkip: () => void;
  onRotateAttempt: () => string | null;
};

function useIsSlow(isSubmitting: boolean): boolean {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    if (!isSubmitting) return;
    const timer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setIsSlow(false);
    };
  }, [isSubmitting]);
  return isSlow;
}

/** Campo escondido que só robô preenche (honeypot). */
function Honeypot({
  register,
}: {
  register: ReturnType<typeof useForm<SaveCardFormValues>>["register"];
}) {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
      <label>
        Website
        <input type="text" tabIndex={-1} autoComplete="off" {...register("website")} />
      </label>
    </div>
  );
}

export function SaveResultCard({
  attemptId,
  answers,
  allowSkip,
  previousSaved = false,
  onSaved,
  onSkip,
  onRotateAttempt,
}: Props) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const form = useForm<SaveCardFormValues>({
    resolver: zodResolver(saveCardFormSchema),
    mode: "onTouched",
    defaultValues: DEFAULT_VALUES,
  });
  const { isSubmitting } = form.formState;
  const isSlow = useIsSlow(isSubmitting);
  const { submit, alertMessage } = useSaveSubmit({ attemptId, answers, onSaved, onRotateAttempt });
  const { control } = form;
  const { fields } = saveCard;

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  return (
    <section aria-labelledby="cartao-titulo" className="mx-auto max-w-5xl px-6 py-12 md:py-20">
      <div className="mx-auto max-w-xl lg:grid lg:max-w-none lg:grid-cols-[5fr_7fr] lg:gap-16">
        <SaveCardIntro ref={titleRef} />
        <div className="hero-in mt-10 rounded-3xl border border-border bg-card p-6 md:p-8 lg:mt-0">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-5">
              <div>
                <h2 className={SECTION_LABEL_CLASS}>{saveCard.fieldsLegend}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{saveCard.fieldsNote}</p>
              </div>
              <TextField
                control={control}
                name="fullName"
                copy={fields.fullName}
                readOnly={isSubmitting}
                inputProps={{
                  autoComplete: "given-name",
                  autoCapitalize: "words",
                  enterKeyHint: "next",
                }}
              />
              <TextField
                control={control}
                name="email"
                copy={fields.email}
                readOnly={isSubmitting}
                inputProps={{
                  type: "email",
                  inputMode: "email",
                  autoComplete: "email",
                  autoCapitalize: "none",
                  spellCheck: false,
                  enterKeyHint: "next",
                }}
              />
              <TextField
                control={control}
                name="phone"
                copy={fields.phone}
                readOnly={isSubmitting}
                format={formatBrPhoneInput}
                inputProps={{
                  type: "tel",
                  inputMode: "tel",
                  autoComplete: "tel-national",
                  enterKeyHint: "done",
                }}
              />
              <Honeypot register={form.register} />
              <RequiredConsents control={control} />
              <OptionalConsents control={control} />
              <SaveCardActions
                isSubmitting={isSubmitting}
                isSlow={isSlow}
                alertMessage={alertMessage}
                allowSkip={allowSkip}
                previousSaved={previousSaved}
                onSkip={onSkip}
              />
            </form>
          </Form>
        </div>
      </div>
      <NonDiagnosticNotice short className="mx-auto mt-10 max-w-xl lg:max-w-none" />
    </section>
  );
}
