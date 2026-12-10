import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useId, useState } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updateAgentSettingsFn } from "../../functions/whatsapp-fns";
import { addToAllowlist, formatPhone, sameList } from "./allowlist";
import { reportError, WHATSAPP_STATUS_KEY } from "./queries";
import type { WhatsappStatus } from "./whatsapp-types";

type Props = { status: WhatsappStatus };

export function AgentSettingsCard({ status }: Props) {
  const queryClient = useQueryClient();
  const switchId = useId();
  const inputId = useId();
  const hintId = useId();
  const [enabled, setEnabled] = useState(status.agentEnabled);
  const [allowlist, setAllowlist] = useState<string[]>(status.allowlist);
  const [draft, setDraft] = useState("");
  const [inputError, setInputError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isConnected = status.status === "connected";
  const dirty = enabled !== status.agentEnabled || !sameList(allowlist, status.allowlist);
  const respondsToEveryone = enabled && allowlist.length === 0;

  const save = useMutation({
    mutationFn: () => updateAgentSettingsFn({ data: { agentEnabled: enabled, allowlist } }),
    onSuccess: () => toast.success("Configuração do agente salva."),
    onError: reportError,
    onSettled: () => {
      setConfirmOpen(false);
      void queryClient.invalidateQueries({ queryKey: WHATSAPP_STATUS_KEY });
    },
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    const result = addToAllowlist(allowlist, draft);
    setAllowlist(result.list);
    setDraft(result.rejected.join(", "));
    setInputError(
      result.rejected.length > 0
        ? `Número inválido: ${result.rejected.join(", ")}. Use DDD e número, com ou sem o 55.`
        : null,
    );
  };

  const handleSave = () => {
    if (respondsToEveryone) setConfirmOpen(true);
    else save.mutate();
  };

  return (
    <section aria-labelledby="whatsapp-agent-title" className="rounded-md border p-5 md:p-6">
      <h2 id="whatsapp-agent-title" className="font-serif text-xl">
        Agente no WhatsApp
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Este é o número real do The Self Map. Comece com o agente restrito a números de teste e abra
        para todos só depois de validar as respostas.
      </p>

      <div className="mt-5 flex items-center justify-between gap-4 rounded-md border p-4">
        <div className="space-y-0.5">
          <Label htmlFor={switchId} className="text-sm font-medium">
            Agente respondendo
          </Label>
          <p className="text-xs text-muted-foreground">
            {isConnected
              ? "Quando ligado, o agente responde as mensagens recebidas."
              : "Conecte o WhatsApp para poder ligar o agente."}
          </p>
        </div>
        <Switch
          id={switchId}
          checked={enabled}
          onCheckedChange={setEnabled}
          disabled={!isConnected || save.isPending}
        />
      </div>

      <div className="mt-5 space-y-2">
        <Label htmlFor={inputId}>Números de teste</Label>
        <form onSubmit={handleAdd} className="flex gap-2">
          <Input
            id={inputId}
            type="tel"
            inputMode="tel"
            value={draft}
            placeholder="(11) 99999-8888"
            aria-describedby={hintId}
            aria-invalid={inputError ? true : undefined}
            disabled={save.isPending}
            onChange={(e) => {
              setDraft(e.target.value);
              setInputError(null);
            }}
            className="min-h-11"
          />
          <Button type="submit" variant="outline" disabled={!draft.trim()} className="min-h-11">
            Adicionar
          </Button>
        </form>
        <p id={hintId} className="text-xs text-muted-foreground">
          Com a lista preenchida, o agente responde só a esses números. Separe vários por vírgula.
        </p>
        {inputError && (
          <p role="alert" className="text-xs text-destructive">
            {inputError}
          </p>
        )}

        {allowlist.length > 0 && (
          <ul aria-label="Números de teste adicionados" className="flex flex-wrap gap-2 pt-1">
            {allowlist.map((phone) => (
              <li
                key={phone}
                className="flex items-center gap-1 rounded-full border bg-secondary py-0.5 pl-3 pr-1 text-sm"
              >
                {formatPhone(phone)}
                <button
                  type="button"
                  aria-label={`Remover ${formatPhone(phone)}`}
                  onClick={() => setAllowlist((list) => list.filter((item) => item !== phone))}
                  disabled={save.isPending}
                  className="grid size-8 place-items-center rounded-full hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {respondsToEveryone && (
        <p role="status" className="mt-4 rounded-md border border-destructive/40 p-3 text-sm">
          Atenção: com o agente ligado e a lista vazia, ele responde a todas as pessoas que
          escreverem para este número.
        </p>
      )}

      <Button
        onClick={handleSave}
        disabled={!dirty || save.isPending}
        className="mt-5 min-h-11 w-full sm:w-auto"
      >
        {save.isPending ? "Salvando..." : "Salvar"}
      </Button>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ligar o agente para todo mundo?</AlertDialogTitle>
            <AlertDialogDescription>
              A lista de números de teste está vazia. Qualquer pessoa que escrever para o número do
              The Self Map receberá resposta do agente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                save.mutate();
              }}
            >
              {save.isPending ? "Salvando..." : "Ligar para todos"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
