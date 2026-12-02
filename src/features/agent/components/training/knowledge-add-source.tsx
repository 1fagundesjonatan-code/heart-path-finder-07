import { useMutation, useQueryClient } from "@tanstack/react-query";
import { FileUp, Loader2, Plus, X } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { isAuthError } from "@/features/auth/error-codes";
import { cn } from "@/lib/utils";
import {
  TITLE_MAX_CHARS,
  checkKnowledgeFile,
  formatBytes,
  titleFromFileName,
} from "../../domain/knowledge-display";
import { MAX_TEXT_DOCUMENT_CHARS } from "../../domain/knowledge-ingest";
import { createTextDocumentFn } from "../../functions/knowledge-fns";
import { KNOWLEDGE_KEY } from "./queries";
import { uploadKnowledgeFile, type UploadPhase } from "./upload-knowledge-file";

const ACCEPT = "application/pdf,video/mp4,video/quicktime,image/png,image/jpeg,image/webp";

const PHASE_PROGRESS: Record<UploadPhase, { value: number; label: string }> = {
  preparing: { value: 10, label: "Preparando o envio" },
  uploading: { value: 60, label: "Enviando o arquivo" },
  confirming: { value: 95, label: "Confirmando" },
};

function useReportError() {
  return (error: unknown) => {
    if (isAuthError(error)) return;
    toast.error(
      error instanceof Error && error.message
        ? error.message
        : "Falha de comunicação com o servidor. Tente de novo.",
    );
  };
}

function TextSource() {
  const queryClient = useQueryClient();
  const ids = { title: useId(), text: useId() };
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const reportError = useReportError();

  const tooLarge = text.trim().length > MAX_TEXT_DOCUMENT_CHARS;
  const canSubmit = title.trim().length > 0 && text.trim().length > 0 && !tooLarge;

  const create = useMutation({
    mutationFn: () => createTextDocumentFn({ data: { title: title.trim(), text } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: KNOWLEDGE_KEY });
      setTitle("");
      setText("");
      toast.success("Texto adicionado. Ele entra na fila de processamento.");
    },
    onError: reportError,
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) create.mutate();
      }}
    >
      <div className="space-y-2">
        <Label htmlFor={ids.title}>Título</Label>
        <Input
          id={ids.title}
          value={title}
          maxLength={TITLE_MAX_CHARS}
          placeholder="Ex.: Perguntas frequentes sobre o teste"
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={ids.text}>Conteúdo</Label>
        <Textarea
          id={ids.text}
          value={text}
          rows={8}
          aria-invalid={tooLarge}
          aria-describedby={`${ids.text}-count`}
          placeholder="Cole aqui o texto que o agente deve conhecer."
          onChange={(e) => setText(e.target.value)}
        />
        <p
          id={`${ids.text}-count`}
          aria-live="polite"
          className={cn(
            "text-xs tabular-nums",
            tooLarge ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {text.length.toLocaleString("pt-BR")} de {MAX_TEXT_DOCUMENT_CHARS.toLocaleString("pt-BR")}{" "}
          caracteres
        </p>
      </div>
      <Button type="submit" disabled={!canSubmit || create.isPending}>
        {create.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
        Adicionar texto
      </Button>
    </form>
  );
}

function FileSource() {
  const queryClient = useQueryClient();
  const ids = { input: useId(), title: useId(), hint: useId() };
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [phase, setPhase] = useState<UploadPhase | null>(null);
  const reportError = useReportError();

  const pick = (candidate: File | undefined) => {
    if (!candidate) return;
    const check = checkKnowledgeFile({ mimeType: candidate.type, sizeBytes: candidate.size });
    if (!check.ok) {
      setError(check.message);
      setFile(null);
      return;
    }
    setError(null);
    setFile(candidate);
    setTitle(titleFromFileName(candidate.name));
  };

  const clear = () => {
    setFile(null);
    setTitle("");
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const upload = useMutation({
    mutationFn: () => {
      if (!file) throw new Error("Nenhum arquivo selecionado.");
      return uploadKnowledgeFile({ title: title.trim(), file }, setPhase);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: KNOWLEDGE_KEY });
      clear();
      toast.success("Arquivo enviado. Ele entra na fila de processamento.");
    },
    onError: reportError,
    onSettled: () => setPhase(null),
  });

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (!upload.isPending) pick(event.dataTransfer.files[0]);
  };

  const progress = phase ? PHASE_PROGRESS[phase] : null;

  return (
    <div className="space-y-4">
      {!file && (
        <label
          htmlFor={ids.input}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={cn(
            "flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-8 text-center transition-colors hover:bg-muted/40 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
            isDragging && "border-foreground/50 bg-muted/60",
          )}
        >
          <FileUp aria-hidden="true" className="size-6 text-muted-foreground" />
          <span className="text-sm font-medium">Arraste um arquivo ou toque para escolher</span>
          <span id={ids.hint} className="text-xs text-muted-foreground">
            PDF até 25 MB, vídeo (MP4, MOV) até 200 MB e imagem (PNG, JPG, WebP) até 10 MB.
          </span>
          <input
            ref={inputRef}
            id={ids.input}
            type="file"
            accept={ACCEPT}
            aria-describedby={ids.hint}
            className="sr-only"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </label>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {file && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim()) upload.mutate();
          }}
        >
          <div className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2">
            <p className="min-w-0 truncate text-sm">
              {file.name} <span className="text-muted-foreground">({formatBytes(file.size)})</span>
            </p>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label="Remover arquivo"
              disabled={upload.isPending}
              onClick={clear}
            >
              <X />
            </Button>
          </div>
          <div className="space-y-2">
            <Label htmlFor={ids.title}>Título</Label>
            <Input
              id={ids.title}
              value={title}
              maxLength={TITLE_MAX_CHARS}
              disabled={upload.isPending}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          {progress && (
            <div className="space-y-1" role="status">
              <Progress value={progress.value} aria-label={progress.label} />
              <p className="text-xs text-muted-foreground">{progress.label}...</p>
            </div>
          )}
          <Button type="submit" disabled={!title.trim() || upload.isPending}>
            {upload.isPending ? <Loader2 className="animate-spin" /> : <FileUp />}
            Enviar arquivo
          </Button>
        </form>
      )}
    </div>
  );
}

export function KnowledgeAddSource() {
  return (
    <section
      aria-labelledby="knowledge-add-title"
      className="space-y-4 rounded-lg border border-border p-4 md:p-6"
    >
      <h2 id="knowledge-add-title" className="font-serif text-xl">
        Adicionar fonte
      </h2>
      <Tabs defaultValue="text">
        <TabsList>
          <TabsTrigger value="text" className="min-h-9">
            Texto
          </TabsTrigger>
          <TabsTrigger value="file" className="min-h-9">
            Arquivo
          </TabsTrigger>
        </TabsList>
        <TabsContent value="text" className="pt-4">
          <TextSource />
        </TabsContent>
        <TabsContent value="file" className="pt-4">
          <FileSource />
        </TabsContent>
      </Tabs>
    </section>
  );
}
