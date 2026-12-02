import { MessageCircle, Phone } from "lucide-react";
import { telUrl, whatsappUrl } from "../domain/contact-links";

const LINK_CLASS =
  "inline-flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground md:size-8";

export function ContactActions({ phone, name }: { phone: string | null; name: string }) {
  const wa = whatsappUrl(phone);
  const tel = telUrl(phone);
  if (!wa && !tel) return null;
  return (
    <span className="inline-flex items-center">
      {wa && (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Abrir WhatsApp de ${name}`}
          className={LINK_CLASS}
        >
          <MessageCircle aria-hidden="true" className="size-4" />
        </a>
      )}
      {tel && (
        <a href={tel} aria-label={`Ligar para ${name}`} className={LINK_CLASS}>
          <Phone aria-hidden="true" className="size-4" />
        </a>
      )}
    </span>
  );
}
