import type { ReactNode } from "react";
import type { Control } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { FormControl, FormDescription, FormField, FormItem, FormLabel } from "@/components/ui/form";
import type { SaveCardFormValues } from "../schemas";
import { FieldError } from "./field-error";
import { CHECKBOX_CLASS, HELP_CLASS, LABEL_CLASS } from "./save-card-styles";

type ConsentName = "terms" | "assessmentStorage" | "aiMemory" | "marketing";

type Props = {
  control: Control<SaveCardFormValues>;
  name: ConsentName;
  label: ReactNode;
  help: ReactNode;
  /** Caixa obrigatória: `aria-required` e mensagem de erro abaixo. */
  required?: boolean;
};

/** Caixa de consentimento do cartão: nenhuma vem marcada; rótulo e ajuda ligados por aria. */
export function ConsentCheckbox({ control, name, label, help, required = false }: Props) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className="space-y-1">
          <div className="flex min-h-11 items-start gap-3 py-2">
            <FormControl>
              <Checkbox
                ref={field.ref}
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
                onBlur={field.onBlur}
                aria-required={required ? "true" : undefined}
                className={CHECKBOX_CLASS}
              />
            </FormControl>
            <FormLabel className={LABEL_CLASS}>{label}</FormLabel>
          </div>
          <FormDescription className={HELP_CLASS}>{help}</FormDescription>
          {required ? (
            <div className="pl-9">
              <FieldError />
            </div>
          ) : null}
        </FormItem>
      )}
    />
  );
}
