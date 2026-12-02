import { File, FileText, ImageIcon, Video, type LucideIcon } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  SOURCE_LABELS,
  formatBytes,
  type KnowledgeDocument,
  type KnowledgeSourceType,
} from "../../domain/knowledge-display";
import { formatVersionDate } from "./format-date";
import { KnowledgeDocumentActions, type DocumentAction } from "./knowledge-document-actions";
import { KnowledgeStatusBadge } from "./knowledge-status-badge";

const ICONS: Record<KnowledgeSourceType, LucideIcon> = {
  text: FileText,
  pdf: File,
  video: Video,
  image: ImageIcon,
};

type Props = {
  documents: readonly KnowledgeDocument[];
  onToggle: (doc: KnowledgeDocument, enabled: boolean) => void;
  onReprocess: (doc: KnowledgeDocument) => void;
  onAction: (action: DocumentAction, doc: KnowledgeDocument) => void;
};

function chunksLabel(doc: KnowledgeDocument): string {
  return doc.chunkCount === null ? "-" : doc.chunkCount.toLocaleString("pt-BR");
}

export function KnowledgeList({ documents, onToggle, onReprocess, onAction }: Props) {
  const actionProps = { onToggle, onReprocess, onAction };
  return (
    <>
      <ul className="space-y-3 md:hidden" aria-label="Documentos da base de conhecimento">
        {documents.map((doc) => {
          const Icon = ICONS[doc.sourceType];
          return (
            <li key={doc.id} className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex items-start gap-3">
                <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium">{doc.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {SOURCE_LABELS[doc.sourceType]} · {formatBytes(doc.sizeBytes)} ·{" "}
                    {chunksLabel(doc)} trechos
                  </p>
                </div>
              </div>
              <div className="flex items-start justify-between gap-3">
                <KnowledgeStatusBadge doc={doc} />
                <KnowledgeDocumentActions doc={doc} {...actionProps} />
              </div>
            </li>
          );
        })}
      </ul>

      <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Título</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Tamanho</TableHead>
              <TableHead className="text-right">Trechos</TableHead>
              <TableHead>Adicionado</TableHead>
              <TableHead className="text-right">Na busca</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {documents.map((doc) => {
              const Icon = ICONS[doc.sourceType];
              return (
                <TableRow key={doc.id}>
                  <TableCell className="max-w-xs break-words font-medium">{doc.title}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-2">
                      <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                      {SOURCE_LABELS[doc.sourceType]}
                    </span>
                  </TableCell>
                  <TableCell>
                    <KnowledgeStatusBadge doc={doc} />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatBytes(doc.sizeBytes)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{chunksLabel(doc)}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {formatVersionDate(doc.createdAt)}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <KnowledgeDocumentActions doc={doc} {...actionProps} />
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
