import { toast } from "sonner";
import { isAuthError } from "@/features/auth/error-codes";

export const WHATSAPP_STATUS_KEY = ["admin", "whatsapp-status"] as const;
export const WHATSAPP_CONFIG_KEY = ["admin", "whatsapp-signup-config"] as const;
export const WHATSAPP_CONVERSATIONS_KEY = ["admin", "whatsapp-conversations"] as const;
export const whatsappConversationKey = (id: string) =>
  ["admin", "whatsapp-conversation", id] as const;

export function reportError(error: unknown) {
  if (isAuthError(error)) return;
  toast.error(
    error instanceof Error && error.message
      ? error.message
      : "Falha de comunicação com o servidor. Tente de novo.",
  );
}
