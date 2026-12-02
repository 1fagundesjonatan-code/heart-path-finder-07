import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { KnowledgeDocument } from "../../domain/knowledge-display";
import { getDocumentPreviewFn } from "../../functions/knowledge-fns";
import { knowledgePreviewKey } from "./queries";

type Props = { doc: KnowledgeDocument | null; onClose: () => void };

function PreviewBody({ id }: { id: string }) {
  const preview = useQuery({
    queryKey: knowledgePreviewKey(id),
    queryFn: () => getDocumentPreviewFn({ data: { id } }),
  });

  if (preview.isPending) {
    return (
      <div role="status" aria-label="Carregando conteúdo" className="space-y-3">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (preview.isError) {
    return (
      <div role="alert" className="space-y-3">
        <p className="text-sm">Não foi possível carregar o conteúdo.</p>
        <Button variant="outline" onClick={() => void preview.refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  const { extractedText, chunks } = preview.data;
  return (
    <Tabs defaultValue="text" className="min-h-0 flex-1">
      <TabsList>
        <TabsTrigger value="text" className="min-h-9">
          Texto extraído
        </TabsTrigger>
        <TabsTrigger value="chunks" className="min-h-9">
          Trechos ({chunks.length.toLocaleString("pt-BR")})
        </TabsTrigger>
      </TabsList>
      <TabsContent value="text">
        {extractedText.trim() ? (
          <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap break-words rounded-md border border-border p-3 text-xs leading-relaxed">
            {extractedText}
          </pre>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum texto foi extraído deste conteúdo.</p>
        )}
      </TabsContent>
      <TabsContent value="chunks">
        {chunks.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum trecho gerado ainda.</p>
        ) : (
          <ol className="max-h-[70vh] space-y-3 overflow-auto">
            {chunks.map((chunk) => (
              <li key={chunk.index} className="rounded-md border border-border p-3">
                <p className="mb-1 text-xs font-medium text-muted-foreground">
                  Trecho {chunk.index + 1}
                </p>
                <p className="whitespace-pre-wrap break-words text-xs leading-relaxed">
                  {chunk.content}
                </p>
              </li>
            ))}
          </ol>
        )}
      </TabsContent>
    </Tabs>
  );
}

export function KnowledgePreviewSheet({ doc, onClose }: Props) {
  return (
    <Sheet open={doc !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="flex w-full flex-col gap-4 overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle className="break-words">{doc?.title}</SheetTitle>
          <SheetDescription>
            O que o agente enxerga deste conteúdo depois do processamento.
          </SheetDescription>
        </SheetHeader>
        {doc && <PreviewBody key={doc.id} id={doc.id} />}
      </SheetContent>
    </Sheet>
  );
}
