import { readRaw } from "@/integrations/supabase/env.server";
import { buildSupportContact, type SupportContact } from "./domain/support-contact";

/** Canal de contato com a equipe, das variáveis `WHATSAPP_PUBLIC_NUMBER` e `SUPPORT_EMAIL`. */
export function getSupportContact(): SupportContact | null {
  return buildSupportContact({
    whatsappNumber: readRaw("WHATSAPP_PUBLIC_NUMBER"),
    email: readRaw("SUPPORT_EMAIL"),
  });
}
