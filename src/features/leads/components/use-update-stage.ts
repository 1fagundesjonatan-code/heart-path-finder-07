import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { isAuthError } from "@/features/auth/error-codes";
import { updateLeadStageFn } from "../functions/leads-fns";
import { LEADS_KEY } from "../query-keys";
import type { EDITABLE_STAGES, LeadRow } from "../schemas";

type EditableStage = (typeof EDITABLE_STAGES)[number];

export function useUpdateStage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: LeadRow["id"]; stage: EditableStage }) =>
      updateLeadStageFn({ data: vars }),
    onSuccess: (result) => {
      if (result.ok) toast.success("Estágio atualizado.");
      else toast.error(result.message);
      void queryClient.invalidateQueries({ queryKey: LEADS_KEY });
    },
    onError: (error) => {
      if (!isAuthError(error)) toast.error("Falha de comunicação com o servidor. Tente de novo.");
    },
  });
}
