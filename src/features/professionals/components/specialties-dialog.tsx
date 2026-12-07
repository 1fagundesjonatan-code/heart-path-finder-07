import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Tags } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { isAuthError, queryRetry } from "@/features/auth/error-codes";
import {
  listSpecialtiesFn,
  saveSpecialtyFn,
  setSpecialtyActiveFn,
} from "../functions/specialties-fns";
import { SPECIALTIES_KEY } from "../query-keys";
import { saveSpecialtySchema } from "../schemas";
import type { ActionResult, Specialty } from "../types";

function useSpecialtyMutation<T>(run: (input: T) => Promise<ActionResult>, onDone?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (result) => {
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: SPECIALTIES_KEY });
      onDone?.();
    },
    onError: (error) => {
      if (!isAuthError(error)) toast.error("Falha de comunicação com o servidor. Tente de novo.");
    },
  });
}

function AddForm() {
  const [label, setLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const add = useSpecialtyMutation(
    (input: { label: string }) => saveSpecialtyFn({ data: input }),
    () => setLabel(""),
  );

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = saveSpecialtySchema.safeParse({ label });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Nome inválido.");
      return;
    }
    setError(null);
    add.mutate(parsed.data);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-1" noValidate>
      <div className="flex gap-2">
        <Input
          aria-label="Nova especialidade"
          aria-invalid={error !== null}
          aria-describedby={error ? "specialty-add-error" : undefined}
          placeholder="Nova especialidade"
          maxLength={80}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="min-h-11"
        />
        <Button type="submit" className="min-h-11" disabled={add.isPending}>
          {add.isPending && <Loader2 aria-hidden="true" className="animate-spin" />}
          Adicionar
        </Button>
      </div>
      {error && (
        <p id="specialty-add-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

function SpecialtyRow({ specialty }: { specialty: Specialty }) {
  const [label, setLabel] = useState(specialty.label);
  const rename = useSpecialtyMutation((input: { id: string; label: string }) =>
    saveSpecialtyFn({ data: input }),
  );
  const toggle = useSpecialtyMutation((input: { id: string; active: boolean }) =>
    setSpecialtyActiveFn({ data: input }),
  );

  const commit = () => {
    const parsed = saveSpecialtySchema.safeParse({ id: specialty.id, label });
    if (!parsed.success) {
      setLabel(specialty.label);
      toast.error(parsed.error.issues[0]?.message ?? "Nome inválido.");
      return;
    }
    if (parsed.data.label === specialty.label) return;
    rename.mutate({ id: specialty.id, label: parsed.data.label });
  };

  return (
    <li className="flex items-center gap-3 py-2">
      <Input
        aria-label={`Nome da especialidade ${specialty.label}`}
        value={label}
        maxLength={80}
        onChange={(e) => setLabel(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="min-h-11"
      />
      <label className="flex min-h-11 shrink-0 items-center gap-2 text-sm">
        <Switch
          checked={specialty.active}
          disabled={toggle.isPending}
          onCheckedChange={(active) => toggle.mutate({ id: specialty.id, active })}
        />
        {specialty.active ? "Ativa" : "Inativa"}
      </label>
    </li>
  );
}

function SpecialtiesList() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: SPECIALTIES_KEY,
    queryFn: () => listSpecialtiesFn(),
    retry: queryRetry,
  });

  if (isPending) {
    return (
      <Skeleton role="status" aria-label="Carregando especialidades" className="h-24 w-full" />
    );
  }
  if (isError) {
    return (
      <div role="alert" className="border-l-2 border-destructive pl-4 text-sm">
        <p>Não foi possível carregar as especialidades.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={() => refetch()}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  if (data.length === 0) {
    return (
      <p className="border-y border-border py-6 text-center text-sm text-muted-foreground">
        Nenhuma especialidade ainda. Use o campo acima para adicionar a primeira.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border">
      {data.map((s) => (
        <SpecialtyRow key={`${s.id}:${s.label}`} specialty={s} />
      ))}
    </ul>
  );
}

export function SpecialtiesDialog() {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Tags aria-hidden="true" />
          Especialidades
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Especialidades</DialogTitle>
          <DialogDescription>
            Renomeie pelo campo ou desative para sumir da escolha. O identificador interno não muda.
          </DialogDescription>
        </DialogHeader>
        <AddForm />
        <SpecialtiesList />
      </DialogContent>
    </Dialog>
  );
}
