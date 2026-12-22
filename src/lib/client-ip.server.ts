import { getRequestHeader } from "@tanstack/react-start/server";

/**
 * IP do cliente atrás da Vercel. `x-vercel-forwarded-for` é preenchido pela Vercel e o cliente não
 * consegue forjá-lo; `x-forwarded-for` e `x-real-ip` só valem como último recurso (dev local).
 * Null quando nenhum cabeçalho chega.
 */
export function clientIp(): string | null {
  const vercel = getRequestHeader("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  if (vercel) return vercel;
  const realIp = getRequestHeader("x-real-ip")?.trim();
  if (realIp) return realIp;
  return getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() || null;
}
