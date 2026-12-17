import { useMutation } from "@tanstack/react-query";
import { Loader2, Scale } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ChatVersionOption } from "../../chat-types";
import type { CompareRequest, CompareResponse } from "../../compare-types";
import {
  COMPARE_SCENARIOS,
  MAX_COMPARE_RUNS,
  getCompareScenario,
} from "../../domain/compare-scenarios";
import { CompareResults } from "./compare-results";

const GENERIC_ERROR = "Não foi possível rodar a comparação. Tente de novo.";

async function runComparison(request: CompareRequest): Promise<CompareResponse> {
  const response = await fetch("/api/chat-compare", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
  });
  if (!response.ok) {
    const message = await response.text().catch(() => "");
    throw new Error(message.length > 0 && message.length < 200 ? message : GENERIC_ERROR);
  }
  return (await response.json()) as CompareResponse;
}

type Props = { versions: ChatVersionOption[] };

export function CompareModelsPanel({ versions }: Props) {
  const initialVersion = versions.find((v) => v.status === "draft") ?? versions[0];
  const [versionId, setVersionId] = useState(String(initialVersion?.id ?? ""));
  const [scenarioId, setScenarioId] = useState<string>(COMPARE_SCENARIOS[0]?.id ?? "");
  const [runs, setRuns] = useState("1");

  const mutation = useMutation({ mutationFn: runComparison });
  const scenario = getCompareScenario(scenarioId);

  const run = () => {
    const parsedVersion = Number(versionId);
    if (!scenario || !Number.isInteger(parsedVersion)) return;
    mutation.mutate({
      versionId: parsedVersion,
      scenarioId: scenario.id,
      runs: Number(runs),
    });
  };

  return (
    <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Roda o mesmo cenário, com o mesmo prompt, no Claude Opus 5.5 e no GPT-5.4 mini, lado a
          lado. Só para decidir a persona no rascunho: o GPT nunca roda em produção. Nada daqui vai
          para o histórico de conversas.
        </p>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="compare-scenario">Cenário</Label>
            <Select value={scenarioId} onValueChange={setScenarioId}>
              <SelectTrigger id="compare-scenario" className="min-h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COMPARE_SCENARIOS.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="compare-runs">Rodadas</Label>
            <Select value={runs} onValueChange={setRuns}>
              <SelectTrigger id="compare-runs" className="min-h-11 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Array.from({ length: MAX_COMPARE_RUNS }, (_, i) => String(i + 1)).map((n) => (
                  <SelectItem key={n} value={n}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-3">
            <Label htmlFor="compare-version">Versão da persona</Label>
            <Select value={versionId} onValueChange={setVersionId}>
              <SelectTrigger id="compare-version" className="min-h-11 w-full">
                <SelectValue placeholder="Escolha a versão" />
              </SelectTrigger>
              <SelectContent>
                {versions.map((version) => (
                  <SelectItem key={version.id} value={String(version.id)}>
                    {`v${version.version}${version.label ? ` · ${version.label}` : ""} (${version.status})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {scenario && (
          <p className="rounded-md bg-muted px-3 py-2 text-sm">
            {scenario.description}
            {scenario.userTurns.length > 1 &&
              ` (${scenario.userTurns.length} mensagens em sequência)`}
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          O Opus não aceita temperatura: rode 3 rodadas para ver a variação. Pode levar até 2
          minutos.
        </p>

        <Button
          type="button"
          className="min-h-11 gap-2"
          onClick={run}
          disabled={mutation.isPending || !scenario || versionId === ""}
        >
          {mutation.isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Scale className="size-4" aria-hidden="true" />
          )}
          {mutation.isPending ? "Comparando..." : "Rodar comparação"}
        </Button>
      </div>

      <div aria-live="polite">
        {mutation.isError && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm"
          >
            <span className="min-w-0 flex-1">{mutation.error.message}</span>
            <Button type="button" variant="outline" size="sm" onClick={run}>
              Tentar de novo
            </Button>
          </div>
        )}
        {mutation.data && <CompareResults result={mutation.data} />}
        {mutation.isIdle && (
          <p className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            Escolha um cenário e rode a comparação para ver as respostas lado a lado.
          </p>
        )}
      </div>
    </div>
  );
}
