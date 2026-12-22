import type { ComponentProps } from "react";
import type { Control } from "react-hook-form";
import { FormControl, FormDescription, FormField, FormItem, FormLabel } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import type { SaveCardFormValues } from "../schemas";
import { FieldError } from "./field-error";
import { INPUT_CLASS } from "./save-card-styles";

type TextFieldName = "fullName" | "email" | "phone";

type Props = {
  control: Control<SaveCardFormValues>;
  name: TextFieldName;
  copy: { label: string; hint: string; placeholder: string };
  readOnly: boolean;
  /** Formata o que a pessoa digita (ex.: máscara do telefone). */
  format?: (value: string) => string;
  inputProps?: Omit<ComponentProps<typeof Input>, "name" | "value" | "onChange" | "onBlur">;
};

/** Campo de texto obrigatório do cartão: rótulo, dica, entrada e erro, ligados por aria. */
export function TextField({ control, name, copy, readOnly, format, inputProps }: Props) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel className="text-[15px] font-medium text-foreground">{copy.label}</FormLabel>
          <FormDescription className="text-sm">{copy.hint}</FormDescription>
          <FormControl>
            <Input
              {...inputProps}
              {...field}
              className={INPUT_CLASS}
              placeholder={copy.placeholder}
              aria-required="true"
              readOnly={readOnly}
              onChange={(event) =>
                field.onChange(format ? format(event.target.value) : event.target.value)
              }
            />
          </FormControl>
          <FieldError />
        </FormItem>
      )}
    />
  );
}
