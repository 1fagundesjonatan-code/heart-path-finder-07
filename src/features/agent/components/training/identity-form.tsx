import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Save } from "lucide-react";
import { useEffect, useId } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { isAuthError } from "@/features/auth/error-codes";
import { cn } from "@/lib/utils";
import {
  IDENTITY_LANGUAGES,
  IDENTITY_LIMITS,
  IDENTITY_MAX_BYTES,
  formatIdentity,
  identitySchema,
  type AgentIdentity,
} from "../../domain/identity";
import { updateDraftVersionFn } from "../../functions/versions";
import type { AgentVersion } from "../../types";
import { IdentityPreview } from "./identity-preview";
import { VERSIONS_KEY, versionKey } from "./queries";

type TextField = keyof typeof IDENTITY_LIMITS;

const FIELDS: readonly {
  name: TextField;
  label: string;
  help: string;
  placeholder: string;
  rows?: number;
  wide?: boolean;
}[] = [
  {
    name: "name",
    label: "Nome do agente",
    help: "Como o agente se chama ao se apresentar.",
    placeholder: "Ex.: Sol",
  },
  {
    name: "employer",
    label: "Para quem trabalha",
    help: "A organização que o agente representa.",
    placeholder: "Ex.: The Self Institute",
  },
  {
    name: "role",
    label: "Quem é",
    help: "Uma frase sobre o papel do agente.",
    placeholder: "Ex.: uma guia de autoconhecimento baseada no Eneagrama",
    rows: 2,
    wide: true,
  },
  {
    name: "does",
    label: "O que faz",
    help: "Os assuntos e tarefas em que o agente ajuda.",
    placeholder: "Ex.: tirar dúvidas sobre o teste, explicar os tipos, orientar os próximos passos",
    rows: 3,
    wide: true,
  },
  {
    name: "audience",
    label: "Público",
    help: "Quem conversa com o agente.",
    placeholder: "Ex.: pessoas que acabaram de fazer o teste e buscam se conhecer melhor",
    rows: 3,
    wide: true,
  },
  {
    name: "tone",
    label: "Tom de voz",
    help: "Como o agente fala: formalidade, calor, ritmo.",
    placeholder: "Ex.: acolhedor, direto, sem jargão",
    rows: 3,
    wide: true,
  },
  {
    name: "never",
    label: "O que nunca faz",
    help: "Uma regra por linha. O agente trata cada linha como proibição.",
    placeholder: "Ex.:\nDar diagnóstico\nPrometer resultado",
    rows: 4,
    wide: true,
  },
  {
    name: "greeting",
    label: "Saudação",
    help: "Como o agente abre a conversa.",
    placeholder: "Ex.: Oi! Eu sou a Sol. Como posso te ajudar hoje?",
    rows: 3,
    wide: true,
  },
  {
    name: "signature",
    label: "Assinatura",
    help: "Fecho das mensagens longas.",
    placeholder: "Ex.: Com carinho, Sol",
  },
];

const LANGUAGE_LABELS: Record<(typeof IDENTITY_LANGUAGES)[number], string> = {
  "pt-BR": "Português do Brasil",
  en: "Inglês",
  es: "Espanhol",
};

function toDefaults(identity: AgentIdentity): AgentIdentity {
  const defaults: AgentIdentity = { language: identity.language ?? "pt-BR" };
  for (const { name } of FIELDS) defaults[name] = identity[name] ?? "";
  return defaults;
}

type Props = {
  version: AgentVersion;
  onDirtyChange: (dirty: boolean) => void;
};

export function IdentityForm({ version, onDirtyChange }: Props) {
  const queryClient = useQueryClient();
  const baseId = useId();
  const isDraft = version.status === "draft";
  const { register, control, handleSubmit, reset, formState } = useForm<AgentIdentity>({
    resolver: zodResolver(identitySchema),
    defaultValues: toDefaults(version.identity),
    mode: "onBlur",
  });
  const values = useWatch({ control });
  const isDirty = isDraft && formState.isDirty;
  const tooLarge = new TextEncoder().encode(JSON.stringify(values)).length > IDENTITY_MAX_BYTES;

  useEffect(() => onDirtyChange(isDirty), [isDirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const save = useMutation({
    mutationFn: (identity: AgentIdentity) =>
      updateDraftVersionFn({
        data: {
          id: version.id,
          label: version.label,
          persona: version.persona,
          typeGuides: version.typeGuides,
          model: version.model,
          maxOutputTokens: version.maxOutputTokens,
          knowledgeEnabled: version.knowledgeEnabled,
          identity,
        },
      }),
    onSuccess: (result, identity) => {
      if (!result.ok) return toast.error(result.message);
      queryClient.setQueryData(versionKey(result.version.id), result.version);
      void queryClient.invalidateQueries({ queryKey: VERSIONS_KEY });
      reset(toDefaults(identity));
      toast.success("Identidade salva.");
    },
    onError: (error) => {
      if (!isAuthError(error)) toast.error("Falha de comunicação com o servidor. Tente de novo.");
    },
  });

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_22rem]">
      <form
        noValidate
        onSubmit={handleSubmit((identity) => save.mutate(identity))}
        className="min-w-0 space-y-6"
      >
        {!isDraft && (
          <p className="rounded-md border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
            Versões ativas e arquivadas não podem ser editadas. Selecione um rascunho ou crie um
            novo para alterar a identidade.
          </p>
        )}

        <fieldset disabled={!isDraft || save.isPending} className="grid gap-5 md:grid-cols-2">
          <legend className="sr-only">Identidade do agente</legend>
          {FIELDS.map((field) => {
            const id = `${baseId}-${field.name}`;
            const limit = IDENTITY_LIMITS[field.name];
            const length = values[field.name]?.length ?? 0;
            const error = formState.errors[field.name]?.message;
            const describedBy = `${id}-help ${id}-count`;
            return (
              <div key={field.name} className={cn("space-y-2", field.wide && "md:col-span-2")}>
                <Label htmlFor={id}>{field.label}</Label>
                {field.rows ? (
                  <Textarea
                    id={id}
                    rows={field.rows}
                    placeholder={field.placeholder}
                    aria-invalid={Boolean(error)}
                    aria-describedby={describedBy}
                    {...register(field.name)}
                  />
                ) : (
                  <Input
                    id={id}
                    placeholder={field.placeholder}
                    aria-invalid={Boolean(error)}
                    aria-describedby={describedBy}
                    {...register(field.name)}
                  />
                )}
                <div className="flex flex-wrap justify-between gap-x-4 text-xs">
                  <p id={`${id}-help`} className="text-muted-foreground">
                    {field.help}
                  </p>
                  <p
                    id={`${id}-count`}
                    aria-live="polite"
                    className={cn(
                      "tabular-nums",
                      length > limit ? "text-destructive" : "text-muted-foreground",
                    )}
                  >
                    {length.toLocaleString("pt-BR")} / {limit.toLocaleString("pt-BR")}
                  </p>
                </div>
                {error && (
                  <p role="alert" className="text-xs text-destructive">
                    {error}
                  </p>
                )}
              </div>
            );
          })}

          <div className="space-y-2">
            <Label htmlFor={`${baseId}-language`}>Idioma</Label>
            <Controller
              control={control}
              name="language"
              render={({ field }) => (
                <Select value={field.value ?? "pt-BR"} onValueChange={field.onChange}>
                  <SelectTrigger id={`${baseId}-language`} aria-describedby={`${baseId}-lang-help`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {IDENTITY_LANGUAGES.map((code) => (
                      <SelectItem key={code} value={code}>
                        {LANGUAGE_LABELS[code]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <p id={`${baseId}-lang-help`} className="text-xs text-muted-foreground">
              O piso de segurança fixa português do Brasil. Outros idiomas exigem revisar o piso.
            </p>
          </div>
        </fieldset>

        {tooLarge && (
          <p role="alert" className="text-sm text-destructive">
            A identidade passou do tamanho máximo. Reduza o texto de alguns campos.
          </p>
        )}

        {isDraft && (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={!isDirty || save.isPending || tooLarge}>
              {save.isPending ? <Loader2 className="animate-spin" /> : <Save />}
              Salvar identidade
            </Button>
            {isDirty && (
              <span className="text-xs text-muted-foreground">Alterações não salvas</span>
            )}
          </div>
        )}
      </form>

      <IdentityPreview
        name={values.name}
        role={values.role}
        greeting={values.greeting}
        promptText={formatIdentity(values)}
      />
    </div>
  );
}
