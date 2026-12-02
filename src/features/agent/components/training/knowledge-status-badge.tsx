import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  STATUS_LABELS,
  isProcessing,
  stageLabel,
  type KnowledgeDocument,
} from "../../domain/knowledge-display";

const DOTS: Record<KnowledgeDocument["status"], string> = {
  pending: "bg-foreground/30",
  processing: "bg-primary",
  ready: "bg-emerald-600",
  failed: "bg-destructive",
};

export function KnowledgeStatusBadge({ doc }: { doc: KnowledgeDocument }) {
  const stage = stageLabel(doc.stage);
  return (
    <div className="space-y-1">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-xs font-medium">
        {isProcessing(doc.status) ? (
          <Loader2 aria-hidden="true" className="size-3 animate-spin" />
        ) : (
          <span aria-hidden="true" className={cn("size-1.5 rounded-full", DOTS[doc.status])} />
        )}
        {STATUS_LABELS[doc.status]}
      </span>
      {doc.status === "processing" && stage && (
        <p className="text-xs text-muted-foreground">{stage}</p>
      )}
      {doc.status === "failed" && (
        <p className="max-w-64 break-words text-xs text-destructive">
          {doc.errorMessage ?? "Não foi possível processar este conteúdo."}
        </p>
      )}
    </div>
  );
}
