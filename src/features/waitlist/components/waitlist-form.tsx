import { useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { joinWaitlistFn } from "../functions/waitlist-fns";
import { formatBrPhoneInput } from "../phone";
import { waitlistFormSchema, type WaitlistFormValues, type WaitlistUtm } from "../schemas";

const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"] as const;

function readUtm(): WaitlistUtm {
  const params = new URLSearchParams(window.location.search);
  const utm: WaitlistUtm = {};
  for (const key of UTM_KEYS) {
    const value = params.get(key)?.trim().slice(0, 200);
    if (value) utm[key] = value;
  }
  return utm;
}

export type WaitlistFormCopy = {
  fields: {
    fullName: { label: string; placeholder: string };
    email: { label: string; placeholder: string };
    phone: { label: string; placeholder: string };
  };
  privacy: { before: string; link: string; after: string };
  marketing: string;
  submit: string;
  submitting: string;
  genericError: string;
};

type Props = {
  copy: WaitlistFormCopy;
  privacyHref: string;
  submitClassName: string;
  onJoined: () => void;
};

export function WaitlistForm({ copy, privacyHref, submitClassName, onJoined }: Props) {
  const startedAt = useRef(Date.now());
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<WaitlistFormValues>({
    resolver: zodResolver(waitlistFormSchema),
    mode: "onBlur",
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      privacyConsent: false,
      marketingConsent: false,
      website: "",
    },
  });
  const { isSubmitting } = form.formState;

  async function onSubmit(values: WaitlistFormValues) {
    setSubmitError(null);
    try {
      const result = await joinWaitlistFn({
        data: { ...values, startedAt: startedAt.current, utm: readUtm() },
      });
      if (result.ok) onJoined();
      else setSubmitError(result.message);
    } catch (error) {
      console.error("waitlist: envio falhou", error instanceof Error ? error.name : "unknown");
      setSubmitError(copy.genericError);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="grid gap-4">
        <FormField
          control={form.control}
          name="fullName"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{copy.fields.fullName.label}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-11"
                  autoComplete="name"
                  placeholder={copy.fields.fullName.placeholder}
                  aria-required="true"
                />
              </FormControl>
              <FormMessage role="alert" />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{copy.fields.email.label}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-11"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder={copy.fields.email.placeholder}
                  aria-required="true"
                />
              </FormControl>
              <FormMessage role="alert" />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="phone"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{copy.fields.phone.label}</FormLabel>
              <FormControl>
                <Input
                  {...field}
                  className="h-11"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder={copy.fields.phone.placeholder}
                  aria-required="true"
                  onChange={(event) => field.onChange(formatBrPhoneInput(event.target.value))}
                />
              </FormControl>
              <FormMessage role="alert" />
            </FormItem>
          )}
        />

        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Website
            <input type="text" tabIndex={-1} autoComplete="off" {...form.register("website")} />
          </label>
        </div>

        <FormField
          control={form.control}
          name="privacyConsent"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-start gap-3">
                <FormControl>
                  <Checkbox
                    checked={field.value}
                    onCheckedChange={(checked) => {
                      field.onChange(checked === true);
                      void form.trigger("privacyConsent");
                    }}
                    onBlur={field.onBlur}
                    aria-required="true"
                    className="mt-0.5 size-5"
                  />
                </FormControl>
                <FormLabel className="cursor-pointer text-sm font-normal leading-snug">
                  {copy.privacy.before}
                  <a
                    href={privacyHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-4"
                  >
                    {copy.privacy.link}
                  </a>
                  {copy.privacy.after}
                </FormLabel>
              </div>
              <FormMessage role="alert" />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="marketingConsent"
          render={({ field }) => (
            <FormItem className="flex items-start gap-3 space-y-0">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(checked) => field.onChange(checked === true)}
                  className="mt-0.5 size-5"
                />
              </FormControl>
              <FormLabel className="cursor-pointer text-sm font-normal leading-snug">
                {copy.marketing}
              </FormLabel>
            </FormItem>
          )}
        />

        {submitError ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {submitError}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={isSubmitting}
          aria-busy={isSubmitting}
          className={submitClassName}
        >
          {isSubmitting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
          {isSubmitting ? copy.submitting : copy.submit}
        </button>
      </form>
    </Form>
  );
}
