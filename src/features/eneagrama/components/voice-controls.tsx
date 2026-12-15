import { Volume2, VolumeX } from "lucide-react";
import type { AudioStatus } from "../hooks/use-question-audio";

type Props = {
  enabled: boolean;
  status: AudioStatus;
  onToggle: () => void;
  onReplay: () => void;
};

const BUTTON =
  "inline-flex h-11 min-w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

export function VoiceControls({ enabled, status, onToggle, onReplay }: Props) {
  const missing = status === "missing";
  const blocked = status === "blocked";

  return (
    <div className="flex items-center">
      <button
        type="button"
        aria-pressed={enabled}
        aria-label="Leitura da afirmação em voz"
        title={enabled ? "Desligar a leitura em voz" : "Ligar a leitura em voz"}
        onClick={onToggle}
        className={`${BUTTON} justify-center`}
      >
        {enabled ? (
          <Volume2 aria-hidden="true" className="size-4" />
        ) : (
          <VolumeX aria-hidden="true" className="size-4" />
        )}
      </button>
      <button
        type="button"
        aria-label={
          missing ? "Áudio indisponível para esta afirmação" : "Ouvir a afirmação de novo"
        }
        disabled={missing}
        onClick={onReplay}
        className={[
          BUTTON,
          "px-3 text-[11px] uppercase tracking-[0.18em] disabled:opacity-40",
          blocked ? "text-foreground" : "",
        ].join(" ")}
      >
        <span aria-hidden="true">{missing ? "sem áudio" : blocked ? "▶ ouvir" : "↻ ouvir"}</span>
      </button>
    </div>
  );
}
