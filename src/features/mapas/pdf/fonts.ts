import { Font } from "@react-pdf/renderer";
import frauncesItalic from "@/features/mapas/pdf/fonts/Fraunces72pt-Italic.ttf?inline";
import frauncesRegular from "@/features/mapas/pdf/fonts/Fraunces72pt-Regular.ttf?inline";
import frauncesSemiBold from "@/features/mapas/pdf/fonts/Fraunces72pt-SemiBold.ttf?inline";
import interRegular from "@/features/mapas/pdf/fonts/Inter-400.ttf?inline";
import interSemiBold from "@/features/mapas/pdf/fonts/Inter-600.ttf?inline";
import { FONTS } from "@/features/mapas/pdf/theme";

let registered = false;

/** Fontes estáticas embutidas no bundle como data URI (ADR 0019). Idempotente. */
export function registerPdfFonts(): void {
  if (registered) return;
  Font.register({
    family: FONTS.serif,
    fonts: [
      { src: frauncesRegular, fontWeight: 400 },
      { src: frauncesSemiBold, fontWeight: 600 },
      { src: frauncesItalic, fontWeight: 400, fontStyle: "italic" },
    ],
  });
  Font.register({
    family: FONTS.sans,
    fonts: [
      { src: interRegular, fontWeight: 400 },
      { src: interSemiBold, fontWeight: 600 },
    ],
  });
  // pt-BR não tem dicionário de hifenização no react-pdf: nunca quebrar palavra no meio.
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}
