type Props = {
  name: string | undefined;
  role: string | undefined;
  greeting: string | undefined;
  promptText: string;
};

export function IdentityPreview({ name, role, greeting, promptText }: Props) {
  const displayName = name?.trim() || "Seu agente";
  const message = greeting?.trim();
  return (
    <aside
      aria-label="Como o agente se apresenta"
      className="min-w-0 space-y-3 xl:sticky xl:top-6 xl:self-start"
    >
      <h3 className="text-sm font-medium">Como o agente se apresenta</h3>
      <div className="rounded-lg border border-border bg-muted/30 p-4">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground"
          >
            {displayName.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{displayName}</p>
            {role?.trim() && <p className="line-clamp-2 text-xs text-muted-foreground">{role}</p>}
          </div>
        </div>
        <p className="mt-4 whitespace-pre-wrap break-words rounded-lg rounded-tl-sm border border-border bg-background px-3 py-2 text-sm">
          {message || "Preencha a saudação para ver a primeira mensagem do agente."}
        </p>
      </div>
      <details className="rounded-md border border-border">
        <summary className="min-h-11 cursor-pointer px-3 py-3 text-xs font-medium">
          Trecho que vai para o prompt
        </summary>
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words border-t border-border px-3 py-2 text-xs leading-relaxed">
          {promptText || "Nenhum campo preenchido."}
        </pre>
      </details>
    </aside>
  );
}
