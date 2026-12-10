import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { isAuthError } from "@/features/auth/error-codes";
import {
  TITLE_MAX_CHARS,
  hasPendingWork,
  type KnowledgeDocument,
} from "../../domain/knowledge-display";
import {
  deleteDocumentFn,
  listKnowledgeDocumentsFn,
  reprocessDocumentFn,
  renameDocumentFn,
  setDocumentEnabledFn,
} from "../../functions/knowledge-fns";
import { KnowledgeAddSource } from "./knowledge-add-source";
import type { DocumentAction } from "./knowledge-document-actions";
import { KnowledgeList } from "./knowledge-list";
import { KnowledgePreviewSheet } from "./knowledge-preview-sheet";
import { KNOWLEDGE_KEY } from "./queries";

const POLL_INTERVAL_MS = 3000;

type Dialogs = { action: Exclude<DocumentAction, "preview">; doc: KnowledgeDocument } | null;

function reportError(error: unknown) {
  if (isAuthError(error)) return;
  toast.error(
    error instanceof Error && error.message
      ? error.message
      : "Falha de comunicação com o servidor. Tente de novo.",
  );
}

function RenameDialog({
  doc,
  onClose,
  onSubmit,
  isPending,
}: {
  doc: KnowledgeDocument;
  onClose: () => void;
  onSubmit: (title: string) => void;
  isPending: boolean;
}) {
  const [title, setTitle] = useState(doc.title);
  const trimmed = title.trim();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (trimmed) onSubmit(trimmed);
          }}
          className="space-y-4"
        >
          <DialogHeader>
            <DialogTitle>Renomear documento</DialogTitle>
            <DialogDescription>
              O título aparece na lista e nas citações do agente.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="knowledge-rename">Título</Label>
            <Input
              id="knowledge-rename"
              value={title}
              maxLength={TITLE_MAX_CHARS}
              autoFocus
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!trimmed || trimmed === doc.title || isPending}>
              {isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function KnowledgeTab() {
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [previewDoc, setPreviewDoc] = useState<KnowledgeDocument | null>(null);

  const list = useQuery({
    queryKey: KNOWLEDGE_KEY,
    queryFn: () => listKnowledgeDocumentsFn(),
    refetchInterval: (query) => (hasPendingWork(query.state.data) ? POLL_INTERVAL_MS : false),
  });
  const documents = list.data ?? [];
  const refresh = () => queryClient.invalidateQueries({ queryKey: KNOWLEDGE_KEY });

  const toggle = useMutation({
    mutationFn: (input: { id: string; enabled: boolean }) => setDocumentEnabledFn({ data: input }),
    onMutate: async ({ id, enabled }) => {
      await queryClient.cancelQueries({ queryKey: KNOWLEDGE_KEY });
      const previous = queryClient.getQueryData<KnowledgeDocument[]>(KNOWLEDGE_KEY);
      queryClient.setQueryData<KnowledgeDocument[]>(KNOWLEDGE_KEY, (docs) =>
        docs?.map((d) => (d.id === id ? { ...d, enabled } : d)),
      );
      return { previous };
    },
    onError: (error, _input, context) => {
      queryClient.setQueryData(KNOWLEDGE_KEY, context?.previous);
      reportError(error);
    },
    onSettled: refresh,
  });

  const rename = useMutation({
    mutationFn: (input: { id: string; title: string }) => renameDocumentFn({ data: input }),
    onSuccess: () => {
      setDialog(null);
      toast.success("Documento renomeado.");
    },
    onError: reportError,
    onSettled: refresh,
  });

  const reprocess = useMutation({
    mutationFn: (id: string) => reprocessDocumentFn({ data: { id } }),
    onSuccess: () => toast.success("Reprocessamento iniciado."),
    onError: reportError,
    onSettled: refresh,
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteDocumentFn({ data: { id } }),
    onSuccess: () => toast.success("Documento excluído."),
    onError: reportError,
    onSettled: () => {
      setDialog(null);
      void refresh();
    },
  });

  const handleAction = (action: DocumentAction, doc: KnowledgeDocument) => {
    if (action === "preview") setPreviewDoc(doc);
    else setDialog({ action, doc });
  };

  return (
    <div className="space-y-8">
      <KnowledgeAddSource />

      <section aria-labelledby="knowledge-list-title" className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="knowledge-list-title" className="font-serif text-xl">
            Conteúdos da base
          </h2>
          {documents.length > 0 && (
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {documents.length.toLocaleString("pt-BR")}{" "}
              {documents.length === 1 ? "documento" : "documentos"}
              {hasPendingWork(documents) && " (atualizando a cada poucos segundos)"}
            </p>
          )}
        </div>

        {list.isPending && (
          <div role="status" aria-label="Carregando documentos" className="space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        )}

        {list.isError && (
          <div role="alert" className="space-y-3 rounded-md border border-border p-6">
            <p className="text-sm">Não foi possível carregar a base de conhecimento.</p>
            <Button variant="outline" onClick={() => void list.refetch()}>
              Tentar de novo
            </Button>
          </div>
        )}

        {list.isSuccess && documents.length === 0 && (
          <div className="rounded-md border border-dashed border-border p-8 text-center">
            <p className="font-serif text-lg">Adicione o primeiro conteúdo</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              Cole um texto ou envie um PDF acima. O agente passa a consultar esse material para
              responder com base no que o The Self Map realmente ensina.
            </p>
          </div>
        )}

        {list.isSuccess && documents.length > 0 && (
          <KnowledgeList
            documents={documents}
            onToggle={(doc, enabled) => toggle.mutate({ id: doc.id, enabled })}
            onReprocess={(doc) => reprocess.mutate(doc.id)}
            onAction={handleAction}
          />
        )}
      </section>

      <KnowledgePreviewSheet doc={previewDoc} onClose={() => setPreviewDoc(null)} />

      {dialog?.action === "rename" && (
        <RenameDialog
          key={dialog.doc.id}
          doc={dialog.doc}
          isPending={rename.isPending}
          onClose={() => setDialog(null)}
          onSubmit={(title) => rename.mutate({ id: dialog.doc.id, title })}
        />
      )}

      <AlertDialog
        open={dialog?.action === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este documento?</AlertDialogTitle>
            <AlertDialogDescription>
              {dialog?.doc.title}: o documento, o arquivo enviado e todos os trechos deixam de
              existir. O agente para de usar esse conteúdo. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (dialog) remove.mutate(dialog.doc.id);
              }}
            >
              {remove.isPending ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
