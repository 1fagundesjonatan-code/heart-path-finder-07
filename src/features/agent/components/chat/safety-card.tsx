import { HeartHandshake, Phone, Siren } from "lucide-react";
import type { SupportContact } from "../../domain/support-contact";

type Props = {
  /** Canal "Falar com a equipe"; sem ele o botão não aparece. */
  support: SupportContact | null;
};

const LINK_CLASS =
  "flex min-h-11 items-center gap-3 rounded-md border border-border bg-background px-4 py-2 text-sm font-medium transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Card fixo de apoio imediato. Fica fora da área rolável do chat e, depois que aparece, só sai
 * quando a conversa muda: novas mensagens não o escondem. Os números são do piso de segurança
 * (CVV 188, SAMU 192); "Falar com a equipe" só abre o canal, quem envia é a pessoa.
 */
export function SafetyCard({ support }: Props) {
  return (
    <section
      aria-label="Apoio imediato"
      className="space-y-2 border-b border-destructive/30 bg-destructive/5 p-4"
    >
      <p className="text-sm font-medium">Você não precisa passar por isso sozinho(a).</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <a href="tel:188" className={LINK_CLASS}>
          <Phone className="size-4 shrink-0" aria-hidden="true" />
          Ligue 188 — CVV, 24h
        </a>
        <a href="tel:192" className={LINK_CLASS}>
          <Siren className="size-4 shrink-0" aria-hidden="true" />
          Emergência: SAMU 192
        </a>
      </div>
      {support && (
        <a
          href={support.href}
          target={support.kind === "whatsapp" ? "_blank" : undefined}
          rel={support.kind === "whatsapp" ? "noopener noreferrer" : undefined}
          className={LINK_CLASS}
        >
          <HeartHandshake className="size-4 shrink-0" aria-hidden="true" />
          Falar com a equipe
          <span className="sr-only">
            {support.kind === "whatsapp" ? " (abre o WhatsApp)" : " (abre o e-mail)"}
          </span>
        </a>
      )}
    </section>
  );
}
