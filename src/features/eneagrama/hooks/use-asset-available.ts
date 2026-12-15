import { useEffect, useState } from "react";

/**
 * Diz se um arquivo de public/ (logo, foto) existe. Começa em false (renderiza o fallback no SSR)
 * e vira true quando a imagem carrega. Evita o ícone de imagem quebrada enquanto o dono não sobe o arquivo.
 */
export function useAssetAvailable(src: string): boolean {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const probe = new Image();
    probe.onload = () => setAvailable(true);
    probe.onerror = () => setAvailable(false);
    probe.src = src;
    return () => {
      probe.onload = null;
      probe.onerror = null;
    };
  }, [src]);

  return available;
}
