import { Eye, MoreHorizontal, Pencil, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import { isProcessing, type KnowledgeDocument } from "../../domain/knowledge-display";

export type DocumentAction = "rename" | "preview" | "delete";

type Props = {
  doc: KnowledgeDocument;
  onToggle: (doc: KnowledgeDocument, enabled: boolean) => void;
  onReprocess: (doc: KnowledgeDocument) => void;
  onAction: (action: DocumentAction, doc: KnowledgeDocument) => void;
};

export function KnowledgeDocumentActions({ doc, onToggle, onReprocess, onAction }: Props) {
  const busy = isProcessing(doc.status);
  return (
    <div className="flex items-center gap-2">
      <Switch
        checked={doc.enabled}
        aria-label={`${doc.enabled ? "Desligar" : "Ligar"} ${doc.title} na busca do agente`}
        onCheckedChange={(enabled) => onToggle(doc, enabled)}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="icon" variant="ghost" aria-label={`Ações para ${doc.title}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => onAction("preview", doc)}
            disabled={doc.status !== "ready"}
          >
            <Eye /> Ver conteúdo extraído
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onAction("rename", doc)}>
            <Pencil /> Renomear
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onReprocess(doc)} disabled={busy}>
            <RefreshCw /> Reprocessar
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => onAction("delete", doc)}
            className="text-destructive focus:text-destructive"
          >
            <Trash2 /> Excluir
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
