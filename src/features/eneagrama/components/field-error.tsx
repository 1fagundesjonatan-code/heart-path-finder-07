import { CircleAlert } from "lucide-react";
import { useFormField } from "@/components/ui/form";

/** Erro de um campo do cartão. `role="alert"` faz o leitor de tela anunciar quando ele aparece. */
export function FieldError() {
  const { error, formMessageId } = useFormField();
  if (!error?.message) return null;
  return (
    <p
      id={formMessageId}
      role="alert"
      className="flex items-start gap-2 text-sm font-medium text-destructive"
    >
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{error.message}</span>
    </p>
  );
}
