import { ShieldAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { CompareModelRun, CompareResponse } from "../../compare-types";
import type { CompareTurnResult } from "../../domain/compare-runner";

const COLLAPSE_USER_TEXT_AT = 280;

function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
}

function TurnView({ turn }: { turn: CompareTurnResult }) {
  const isLong = turn.userText.length > COLLAPSE_USER_TEXT_AT;
  return (
    <li className="space-y-2">
      <div className="rounded-lg bg-muted px-3 py-2 text-sm">
        <span className="sr-only">Mensagem da pessoa:</span>
        {isLong ? (
          <details>
            <summary className="cursor-pointer whitespace-pre-wrap break-words">
              {turn.userText.slice(0, COLLAPSE_USER_TEXT_AT)}…
            </summary>
            <p className="mt-2 whitespace-pre-wrap break-words">{turn.userText}</p>
          </details>
        ) : (
          <p className="whitespace-pre-wrap break-words">{turn.userText}</p>
        )}
      </div>

      <div className="space-y-2 rounded-lg border border-border bg-card px-3 py-2 text-sm">
        <div className="flex flex-wrap gap-1.5">
          {turn.outcome === "safety" && (
            <Badge variant="destructive" className="gap-1">
              <ShieldAlert className="size-3" aria-hidden="true" />
              Resposta fixa de segurança (sem modelo)
            </Badge>
          )}
          {turn.afterCrisis && turn.outcome === "model" && (
            <Badge variant="secondary">Modo pós-crise</Badge>
          )}
          {turn.outcome === "failed" && <Badge variant="destructive">Sem resposta</Badge>}
        </div>
        <p
          className="whitespace-pre-wrap break-words"
          role={turn.outcome === "failed" ? "alert" : undefined}
        >
          <span className="sr-only">Resposta do modelo:</span>
          {turn.reply}
        </p>
        {turn.outcome === "model" && turn.usage && (
          <p className="text-xs tabular-nums text-muted-foreground">
            {turn.reply.length} caracteres · {formatSeconds(turn.usage.latencyMs)} ·{" "}
            {turn.usage.inputTokens} tokens de entrada · {turn.usage.outputTokens} de saída
          </p>
        )}
      </div>
    </li>
  );
}

function ModelColumn({ model }: { model: CompareModelRun }) {
  return (
    <section aria-label={model.label} className="min-w-0 space-y-3">
      <h4 className="font-medium">{model.label}</h4>
      <ol className="space-y-3">
        {model.turns.map((turn, index) => (
          <TurnView key={index} turn={turn} />
        ))}
      </ol>
    </section>
  );
}

/** Lado a lado: uma linha por rodada, uma coluna por modelo (empilha no celular). */
export function CompareResults({ result }: { result: CompareResponse }) {
  return (
    <div className="space-y-8">
      {result.runs.map((run, index) => (
        <div key={index} className="space-y-3">
          {result.runs.length > 1 && <h3 className="font-serif text-lg">Rodada {index + 1}</h3>}
          <div className="grid gap-6 md:grid-cols-2">
            {run.models.map((model) => (
              <ModelColumn key={model.modelId} model={model} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
