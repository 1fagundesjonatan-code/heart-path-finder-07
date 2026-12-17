import { useId } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { types } from "@/data/enneagram";
import type { ChatVersionOption } from "../../chat-types";

const NO_TYPE = "none";

const STATUS_LABEL: Record<ChatVersionOption["status"], string> = {
  draft: "rascunho",
  active: "ativa",
  archived: "arquivada",
};

function versionLabel(version: ChatVersionOption): string {
  const name = version.label ? ` · ${version.label}` : "";
  return `v${version.version}${name} (${STATUS_LABEL[version.status]})`;
}

type Props = {
  versions: ChatVersionOption[];
  versionId: number;
  simulatedType: number | null;
  simulatedCommitment: boolean;
  onVersionChange: (versionId: number) => void;
  onTypeChange: (simulatedType: number | null) => void;
  onCommitmentChange: (simulatedCommitment: boolean) => void;
};

export function ChatControls({
  versions,
  versionId,
  simulatedType,
  simulatedCommitment,
  onVersionChange,
  onTypeChange,
  onCommitmentChange,
}: Props) {
  const commitmentId = useId();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="chat-version">Versão da persona</Label>
        <Select value={String(versionId)} onValueChange={(value) => onVersionChange(Number(value))}>
          <SelectTrigger id="chat-version" className="min-h-11 w-full">
            <SelectValue placeholder="Escolha a versão" />
          </SelectTrigger>
          <SelectContent>
            {versions.map((version) => (
              <SelectItem key={version.id} value={String(version.id)}>
                {versionLabel(version)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="chat-type">Mapa de teste (tipo do Eneagrama)</Label>
        <Select
          value={simulatedType === null ? NO_TYPE : String(simulatedType)}
          onValueChange={(value) => onTypeChange(value === NO_TYPE ? null : Number(value))}
        >
          <SelectTrigger id="chat-type" className="min-h-11 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_TYPE}>Não informado</SelectItem>
            {Object.entries(types).map(([key, type]) => (
              <SelectItem key={key} value={key}>
                {type.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          Com um tipo, o prompt recebe o Mapa de teste (asas, estresse, segurança e 9 pontuações de
          exemplo).
        </p>
      </div>

      <div className="flex min-h-11 items-center gap-3 sm:col-span-2">
        <Switch
          id={commitmentId}
          checked={simulatedCommitment}
          onCheckedChange={onCommitmentChange}
          aria-describedby={`${commitmentId}-hint`}
        />
        <div className="space-y-0.5">
          <Label htmlFor={commitmentId}>Simular compromisso de 3 dias atrás</Label>
          <p id={`${commitmentId}-hint`} className="text-xs text-muted-foreground">
            Contexto de teste: a pessoa combinou conversar com a irmã e ainda não voltou. A memória
            real chega em outra entrega.
          </p>
        </div>
      </div>
    </div>
  );
}
