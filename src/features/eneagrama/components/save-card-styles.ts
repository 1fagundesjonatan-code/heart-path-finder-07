export const FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

// Sobrescritas de contraste só neste cartão (spec de UX, 6.5): o tema atual deixa borda de campo e
// de caixa abaixo de 3:1 e o foco dourado fraco. Os componentes compartilhados não são tocados.
export const INPUT_CLASS =
  "h-12 border-foreground/60 bg-background text-base shadow-none focus-visible:ring-2 focus-visible:ring-foreground aria-[invalid=true]:border-destructive read-only:bg-secondary/40";
export const CHECKBOX_CLASS =
  "mt-0.5 size-6 rounded-md border-2 border-foreground/70 shadow-none data-[state=checked]:bg-foreground data-[state=checked]:text-background focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2";
export const LABEL_CLASS = "cursor-pointer text-[15px] font-normal leading-snug text-foreground";
export const HELP_CLASS = "pl-9 text-sm leading-snug text-muted-foreground";
export const SECTION_LABEL_CLASS =
  "text-xs font-medium uppercase tracking-[0.2em] text-foreground/70";
