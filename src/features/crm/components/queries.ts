import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { isAuthError, queryRetry } from "@/features/auth/error-codes";
import type { LeadStage } from "@/shared/lead-stage";
import { getLeadFn, listLeadsFn, markLeadReadFn, moveLeadFn } from "../functions/leads-fns";
import { LEADS_KEY, leadKey } from "../query-keys";
import type { LeadList } from "../types";

/** Rede de segurança caso o canal Realtime caia: o quadro nunca fica parado por mais que isso. */
const SAFETY_POLL_MS = 60_000;

export const leadsQueryOptions = queryOptions({
  queryKey: LEADS_KEY,
  queryFn: () => listLeadsFn(),
  refetchInterval: SAFETY_POLL_MS,
  retry: queryRetry,
});

export const leadDetailQueryOptions = (id: string) =>
  queryOptions({
    queryKey: leadKey(id),
    queryFn: () => getLeadFn({ data: { id } }),
    refetchInterval: SAFETY_POLL_MS,
    retry: queryRetry,
  });

export function reportCrmError(error: unknown) {
  if (isAuthError(error)) return;
  toast.error(
    error instanceof Error && error.message
      ? error.message
      : "Falha de comunicação com o servidor. Tente de novo.",
  );
}

type MoveInput = { id: string; to: LeadStage };

/** Move com UI otimista: o card vai para a nova coluna na hora e volta se o servidor recusar. */
export function useMoveLead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, to }: MoveInput) => {
      const result = await moveLeadFn({ data: { id, to } });
      if (!result.ok) throw new Error(result.message);
    },
    onMutate: async ({ id, to }) => {
      await queryClient.cancelQueries({ queryKey: LEADS_KEY });
      const previous = queryClient.getQueryData<LeadList>(LEADS_KEY);
      if (previous) {
        queryClient.setQueryData<LeadList>(LEADS_KEY, {
          ...previous,
          leads: previous.leads.map((lead) => (lead.id === id ? { ...lead, stage: to } : lead)),
        });
      }
      return { previous };
    },
    onError: (error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(LEADS_KEY, context.previous);
      reportCrmError(error);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: LEADS_KEY }),
  });
}

export function useMarkLeadRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const result = await markLeadReadFn({ data: { id } });
      if (!result.ok) throw new Error(result.message);
    },
    onError: reportCrmError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: LEADS_KEY }),
  });
}
