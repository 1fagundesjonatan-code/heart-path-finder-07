import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus } from "lucide-react";
import { useCallback, useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { isAuthError } from "@/features/auth/error-codes";
import { createDraftVersionFn } from "../../functions/versions";
import type { AgentVersionStatus } from "../../types";
import { IdentityForm } from "./identity-form";
import { VERSIONS_KEY, versionKey } from "./queries";
import { useVersionSelection } from "./use-version-selection";

const STATUS_LABELS: Record<AgentVersionStatus, string> = {
  draft: "Rascunho",
  active: "Ativa",
  archived: "Arquivada",
};

export function IdentityTab() {
  const queryClient = useQueryClient();
  const selectId = useId();
  const [dirty, setDirty] = useState(false);
  const { list, versions, currentId, setSelectedId, detail } = useVersionSelection("draft");

  const create = useMutation({
    mutationFn: () => createDraftVersionFn({ data: {} }),
    onSuccess: (result) => {
      if (!result.ok) return toast.error(result.message);
      queryClient.setQueryData(versionKey(result.version.id), result.version);
      void queryClient.invalidateQueries({ queryKey: VERSIONS_KEY });
      setSelectedId(result.version.id);
      toast.success("Rascunho criado.");
    },
    onError: (error) => {
      if (!isAuthError(error)) toast.error("Falha de comunicação com o servidor. Tente de novo.");
    },
  });

  const handleSelect = (value: string) => {
    const id = Number(value);
    if (id === currentId) return;
    if (dirty && !window.confirm("Descartar as alterações não salvas deste rascunho?")) return;
    setSelectedId(id);
  };
  const handleDirtyChange = useCallback((value: boolean) => setDirty(value), []);

  if (list.isPending) {
    return (
      <div role="status" aria-label="Carregando versões" className="space-y-3">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (list.isError) {
    return (
      <div role="alert" className="space-y-3 rounded-md border border-border p-6">
        <p className="text-sm">Não foi possível carregar as versões do agente.</p>
        <Button variant="outline" onClick={() => void list.refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }

  if (versions.length === 0) {
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-md border border-dashed border-border p-8 text-center">
        <h2 className="font-serif text-2xl">Nenhuma versão ainda</h2>
        <p className="text-sm text-muted-foreground">
          A identidade é versionada junto da persona. Crie um rascunho para começar.
        </p>
        <Button onClick={() => create.mutate()} disabled={create.isPending}>
          {create.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
          Criar primeira versão
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-56 space-y-2">
          <Label htmlFor={selectId}>Versão</Label>
          <Select
            value={currentId === null ? undefined : String(currentId)}
            onValueChange={handleSelect}
          >
            <SelectTrigger id={selectId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {versions.map((v) => (
                <SelectItem key={v.id} value={String(v.id)}>
                  Versão {v.version} ({STATUS_LABELS[v.status]})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button variant="outline" onClick={() => create.mutate()} disabled={create.isPending}>
          {create.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
          Novo rascunho
        </Button>
      </div>

      {detail.isPending && (
        <div role="status" aria-label="Carregando versão" className="space-y-3">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-96 w-full" />
        </div>
      )}
      {detail.isError && (
        <div role="alert" className="space-y-3 rounded-md border border-border p-6">
          <p className="text-sm">Não foi possível carregar esta versão.</p>
          <Button variant="outline" onClick={() => void detail.refetch()}>
            Tentar de novo
          </Button>
        </div>
      )}
      {detail.data && (
        <IdentityForm
          key={detail.data.id}
          version={detail.data}
          onDirtyChange={handleDirtyChange}
        />
      )}
    </div>
  );
}
