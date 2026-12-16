import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, MessageCircle, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  completeEmbeddedSignupFn,
  disconnectWhatsappFn,
  getEmbeddedSignupConfigFn,
  getWhatsappStatusFn,
  refreshWhatsappStatusFn,
} from "../../functions/whatsapp-fns";
import { formatVersionDate } from "../training/format-date";
import { formatPhone } from "./allowlist";
import {
  loadFacebookSdk,
  runEmbeddedSignup,
  SignupError,
  type FacebookSdk,
} from "./embedded-signup";
import { ManualConnectionForm } from "./manual-connection-form";
import { reportError, WHATSAPP_CONFIG_KEY, WHATSAPP_STATUS_KEY } from "./queries";
import type { WhatsappStatus } from "./whatsapp-types";

const STEPS = [
  "Clique em Conectar WhatsApp: abre uma janela da Meta.",
  "No celular, abra o app WhatsApp Business e escaneie o QR code mostrado na janela.",
  "Confirme o vínculo. O número continua funcionando normalmente no app do celular.",
] as const;

const QUALITY_LABELS: Record<string, string> = { GREEN: "Alta", YELLOW: "Média", RED: "Baixa" };

const STATUS_BADGES: Record<
  WhatsappStatus["status"],
  { label: string; variant: "default" | "secondary" | "destructive" }
> = {
  connected: { label: "Conectado", variant: "default" },
  disconnected: { label: "Desconectado", variant: "secondary" },
  error: { label: "Precisa reconectar", variant: "destructive" },
};

type Props = { isAdmin: boolean };

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium">{value || "Não informado"}</dd>
    </div>
  );
}

export function ConnectionCard({ isAdmin }: Props) {
  const queryClient = useQueryClient();
  const [sdk, setSdk] = useState<FacebookSdk | null>(null);
  const [sdkError, setSdkError] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const statusQuery = useQuery({
    queryKey: WHATSAPP_STATUS_KEY,
    queryFn: () => getWhatsappStatusFn(),
  });
  const status = statusQuery.data?.status ?? "disconnected";
  const canConnect = isAdmin && statusQuery.isSuccess && status !== "connected";

  const configQuery = useQuery({
    queryKey: WHATSAPP_CONFIG_KEY,
    queryFn: () => getEmbeddedSignupConfigFn(),
    enabled: canConnect,
    staleTime: Infinity,
  });
  const config = configQuery.data;

  // O SDK é carregado antes do clique para o popup abrir direto do gesto do usuário.
  useEffect(() => {
    if (!config) return;
    let active = true;
    loadFacebookSdk(config.appId, config.graphVersion)
      .then((loaded) => active && setSdk(loaded))
      .catch((error: unknown) => {
        if (active)
          setSdkError(error instanceof Error ? error.message : "Falha ao carregar o SDK.");
      });
    return () => {
      active = false;
    };
  }, [config]);

  const connect = useMutation({
    mutationFn: async () => {
      if (!sdk || !config) throw new SignupError("A conexão ainda está sendo preparada.");
      const result = await runEmbeddedSignup(sdk, config.configId);
      return completeEmbeddedSignupFn({ data: result });
    },
    onSuccess: () => toast.success("WhatsApp conectado."),
    onError: reportError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: WHATSAPP_STATUS_KEY }),
  });

  const refresh = useMutation({
    mutationFn: () => refreshWhatsappStatusFn(),
    onError: reportError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: WHATSAPP_STATUS_KEY }),
  });

  const disconnect = useMutation({
    mutationFn: () => disconnectWhatsappFn(),
    onSuccess: () => toast.success("WhatsApp desconectado."),
    onError: reportError,
    onSettled: () => {
      setConfirmDisconnect(false);
      void queryClient.invalidateQueries({ queryKey: WHATSAPP_STATUS_KEY });
    },
  });

  const badge = STATUS_BADGES[status];
  const data = statusQuery.data;
  const connectDisabled = !sdk || connect.isPending;

  return (
    <section aria-labelledby="whatsapp-connection-title" className="rounded-md border p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="whatsapp-connection-title" className="flex items-center gap-2 font-serif text-xl">
            <MessageCircle className="size-5" aria-hidden="true" />
            Conexão com o WhatsApp
          </h2>
          <p className="text-sm text-muted-foreground">
            Número oficial do The Self Map, ligado pela API da Meta.
          </p>
        </div>
        {statusQuery.isSuccess && <Badge variant={badge.variant}>{badge.label}</Badge>}
      </div>

      {statusQuery.isPending && (
        <div role="status" aria-label="Carregando status" className="mt-5 space-y-3">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-5 w-64" />
        </div>
      )}

      {statusQuery.isError && (
        <div role="alert" className="mt-5 space-y-3">
          <p className="text-sm">Não foi possível carregar o status da conexão.</p>
          <Button variant="outline" onClick={() => void statusQuery.refetch()}>
            Tentar de novo
          </Button>
        </div>
      )}

      {statusQuery.isSuccess && data && status !== "disconnected" && (
        <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Detail
            label="Número"
            value={data.displayPhoneNumber ? formatPhone(data.displayPhoneNumber) : null}
          />
          <Detail label="Nome verificado" value={data.verifiedName} />
          <Detail
            label="Qualidade"
            value={
              data.qualityRating ? (QUALITY_LABELS[data.qualityRating] ?? data.qualityRating) : null
            }
          />
          <Detail
            label="Conectado desde"
            value={data.connectedAt ? formatVersionDate(data.connectedAt) : null}
          />
        </dl>
      )}

      {statusQuery.isSuccess && status === "error" && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          A conexão perdeu a autorização. Reconecte para o agente voltar a receber e responder
          mensagens.
        </p>
      )}

      {statusQuery.isSuccess && !isAdmin && (
        <p className="mt-5 text-sm text-muted-foreground">
          Somente administradores conectam ou desconectam o número.
        </p>
      )}

      {canConnect && (
        <div className="mt-5 space-y-6">
          <ManualConnectionForm />
          <div className="space-y-4 border-t pt-5">
            <div className="space-y-1">
              <h3 className="text-base font-medium">Conexão por QR code</h3>
              <p className="text-sm text-muted-foreground">
                Requer que o app da Meta seja Tech Provider (cadastro incorporado).
              </p>
            </div>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
              {STEPS.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {(configQuery.isError || sdkError) && (
              <p role="alert" className="text-sm text-destructive">
                {sdkError ??
                  "Não foi possível preparar a conexão. Confira as chaves da Meta no servidor."}
              </p>
            )}
            <Button
              onClick={() => connect.mutate()}
              disabled={connectDisabled}
              className="min-h-11 w-full sm:w-auto"
            >
              {connect.isPending || (!sdk && !configQuery.isError && !sdkError) ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : null}
              {connect.isPending
                ? "Aguardando a Meta..."
                : status === "error"
                  ? "Reconectar WhatsApp"
                  : "Conectar WhatsApp"}
            </Button>
          </div>
        </div>
      )}

      {isAdmin && statusQuery.isSuccess && status !== "disconnected" && (
        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => refresh.mutate()}
            disabled={refresh.isPending}
            className="min-h-11"
          >
            <RefreshCw className={refresh.isPending ? "animate-spin" : ""} aria-hidden="true" />
            Atualizar status
          </Button>
          <Button
            variant="outline"
            onClick={() => setConfirmDisconnect(true)}
            className="min-h-11 text-destructive hover:text-destructive"
          >
            Desconectar
          </Button>
        </div>
      )}

      <AlertDialog open={confirmDisconnect} onOpenChange={setConfirmDisconnect}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desconectar o WhatsApp?</AlertDialogTitle>
            <AlertDialogDescription>
              O agente deixa de receber e responder mensagens por este número. Se o número foi
              conectado por QR code, para desvincular por completo abra o app WhatsApp Business em
              Configurações, Conta, Plataforma de negócios e desconecte a conta por lá também.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                disconnect.mutate();
              }}
            >
              {disconnect.isPending ? "Desconectando..." : "Desconectar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
