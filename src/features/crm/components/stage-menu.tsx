import { ArrowRightLeft, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { staffMoveError } from "../domain/stage-transitions";
import { LEAD_STAGES, type LeadStage } from "@/shared/lead-stage";
import { STAGE_LABELS } from "./stage-labels";

type Props = {
  stage: LeadStage;
  leadName: string;
  hasProfessional: boolean;
  onMove: (to: LeadStage) => void;
  variant: "icon" | "button";
};

/** Alternativa por teclado e por toque ao arrastar: toda movimentação passa por aqui também. */
export function StageMenu({ stage, leadName, hasProfessional, onMove, variant }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {variant === "icon" ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 text-muted-foreground"
            aria-label={`Mover ${leadName} para outra etapa`}
          >
            <ArrowRightLeft aria-hidden="true" />
          </Button>
        ) : (
          <Button type="button" variant="outline" className="min-h-11">
            Mover para
            <ChevronDown aria-hidden="true" />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48">
        <DropdownMenuLabel>Mover para</DropdownMenuLabel>
        {LEAD_STAGES.filter((target) => target !== stage).map((target) => {
          const blocked =
            staffMoveError(stage, target, { hasProfessional }) === "needs_professional";
          return (
            <DropdownMenuItem
              key={target}
              className="min-h-11 flex-col items-start gap-0"
              disabled={blocked}
              onSelect={() => onMove(target)}
            >
              {STAGE_LABELS[target]}
              {blocked && (
                <span className="text-xs text-muted-foreground">Requer profissional atribuído</span>
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
