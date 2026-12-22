import type { Control } from "react-hook-form";
import { pendingRoutes } from "@/features/landing/content";
import { saveCard } from "../content";
import type { SaveCardFormValues } from "../schemas";
import { SUPPORT_CONTACT } from "../support-contact";
import { ConsentCheckbox } from "./consent-checkbox";
import { SECTION_LABEL_CLASS } from "./save-card-styles";

type Props = { control: Control<SaveCardFormValues> };

function NewTabLink({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline underline-offset-4"
    >
      {children}
    </a>
  );
}

function TermsLabel() {
  const { terms } = saveCard.consent;
  return (
    <>
      {terms.before}
      <NewTabLink href={pendingRoutes.terms}>{terms.termsLink}</NewTabLink>
      {terms.between}
      <NewTabLink href={pendingRoutes.privacy}>{terms.privacyLink}</NewTabLink>
      {terms.after}
      <span className="sr-only"> {terms.newTab}</span>
    </>
  );
}

/** Consentimentos obrigatórios (termos e guarda das respostas) e opcionais (memória do Guia, e-mail). */
export function RequiredConsents({ control }: Props) {
  const { consent } = saveCard;
  return (
    <fieldset className="grid gap-1 border-t border-border pt-5">
      <legend className={`flex items-baseline gap-2 pr-2 ${SECTION_LABEL_CLASS}`}>
        {consent.storageLegend}
        <span className="tracking-normal normal-case text-muted-foreground">
          ({consent.storageLegendTag})
        </span>
      </legend>
      <ConsentCheckbox
        control={control}
        name="terms"
        required
        label={<TermsLabel />}
        help={consent.terms.help(SUPPORT_CONTACT)}
      />
      <ConsentCheckbox
        control={control}
        name="assessmentStorage"
        required
        label={consent.storage.label}
        help={consent.storage.help}
      />
    </fieldset>
  );
}

export function OptionalConsents({ control }: Props) {
  const { consent } = saveCard;
  return (
    <fieldset className="grid gap-1">
      <legend className={`pr-2 ${SECTION_LABEL_CLASS}`}>{consent.optionalLegend}</legend>
      <ConsentCheckbox
        control={control}
        name="aiMemory"
        label={consent.aiMemory.label}
        help={consent.aiMemory.help}
      />
      <ConsentCheckbox
        control={control}
        name="marketing"
        label={consent.marketing.label}
        help={consent.marketing.help}
      />
    </fieldset>
  );
}
