import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { connectWhatsappManuallyFn } from "../../functions/whatsapp-fns";
import { reportError, WHATSAPP_STATUS_KEY } from "./queries";

const STEPS = [
  "No Gerenciador de Negócios, abra Configurações do negócio, Usuários, Usuários do sistema.",
  "Crie (ou escolha) um usuário do sistema administrador e atribua o app e a conta do WhatsApp Business a ele.",
  "Clique em Gerar token, marque whatsapp_business_messaging e whatsapp_business_management e defina a validade como Nunca.",
  "Os IDs ficam em Gerenciador do WhatsApp, Ferramentas de API (ID da conta e ID do número de telefone).",
] as const;

const ID_PATTERN = "[0-9]{5,32}";

export function ManualConnectionForm() {
  const queryClient = useQueryClient();
  const formId = useId();
  const [wabaId, setWabaId] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [accessToken, setAccessToken] = useState("");

  const connect = useMutation({
    mutationFn: () => connectWhatsappManuallyFn({ data: { wabaId, phoneNumberId, accessToken } }),
    onSuccess: (result) => {
      setAccessToken("");
      toast.success("WhatsApp conectado.");
      if (result.warning) toast.warning(result.warning);
    },
    onError: reportError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: WHATSAPP_STATUS_KEY }),
  });

  const canSubmit =
    wabaId.trim() !== "" && phoneNumberId.trim() !== "" && accessToken.trim().length >= 20;

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (canSubmit && !connect.isPending) connect.mutate();
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-base font-medium">Conexão manual (número já cadastrado na Meta)</h3>
        <p className="text-sm text-muted-foreground">
          Use quando o número já está registrado na API de Nuvem. Não exige QR code nem o cadastro
          incorporado.
        </p>
      </div>

      <details className="group rounded-md border bg-muted/30 px-3 py-2 text-sm">
        <summary className="min-h-8 cursor-pointer select-none font-medium">
          Onde pegar o token e os IDs
        </summary>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-muted-foreground">
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </details>

      <form onSubmit={handleSubmit} className="space-y-4" autoComplete="off">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={`${formId}-waba`}>ID da conta do WhatsApp Business</Label>
            <Input
              id={`${formId}-waba`}
              value={wabaId}
              onChange={(e) => setWabaId(e.target.value)}
              inputMode="numeric"
              pattern={ID_PATTERN}
              placeholder="2477344166124740"
              autoComplete="off"
              required
              className="min-h-11"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${formId}-phone`}>ID do número de telefone</Label>
            <Input
              id={`${formId}-phone`}
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              inputMode="numeric"
              pattern={ID_PATTERN}
              placeholder="1464168396774811"
              autoComplete="off"
              required
              className="min-h-11"
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${formId}-token`}>Token de acesso permanente</Label>
          <Input
            id={`${formId}-token`}
            type="password"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            required
            minLength={20}
            maxLength={1000}
            aria-describedby={`${formId}-token-hint`}
            className="min-h-11"
          />
          <p id={`${formId}-token-hint`} className="text-xs text-muted-foreground">
            Guardado cifrado no servidor e nunca exibido de novo.
          </p>
        </div>
        <Button
          type="submit"
          disabled={!canSubmit || connect.isPending}
          className="min-h-11 w-full sm:w-auto"
        >
          {connect.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {connect.isPending ? "Validando com a Meta..." : "Conectar número"}
        </Button>
      </form>
    </div>
  );
}
