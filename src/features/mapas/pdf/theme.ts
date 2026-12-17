/** O desenho da especificação está em px a 96 dpi; o PDF usa pt. */
export const PX = 0.75;

export const COLORS = {
  paper: "#F6F1E7",
  ink: "#1C1F22",
  gold: "#7A5A1E",
  slate: "#2F3B45",
  panel: "#ECE5D6",
  line: "#C9BFAE",
  dark: "#141414",
  darkGold: "#D4B26A",
  darkText: "#EDE6D6",
} as const;

export const FONTS = { serif: "Fraunces", sans: "Inter" } as const;

/** Moldura a 18 pt da borda, conteúdo a 48 pt (ADR 0019). */
export const FRAME_INSET = 18;
export const CONTENT_INSET = 54;
export const FOOTER_HEIGHT = 22;
export const CONTENT_FOOTER_GAP = 16;
/** Distância, em pt, da borda de baixo até onde o conteúdo pode chegar (acima do rodapé). */
export const CONTENT_BOTTOM = CONTENT_INSET + FOOTER_HEIGHT + CONTENT_FOOTER_GAP;

export const SIZES = {
  body: 11,
  bodySmall: 10.5,
  label: 8.5,
  heading: 22,
  title: 46,
} as const;
