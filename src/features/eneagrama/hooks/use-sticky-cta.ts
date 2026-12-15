import { useEffect, useState } from "react";

/**
 * Mostra o botão fixo do mobile só depois de rolar além do hero e esconde quando o CTA final
 * ou o rodapé estão na tela (para não cobrir o aviso clínico).
 */
export function useStickyCta(heroId: string, hideIds: readonly string[]): boolean {
  const [pastHero, setPastHero] = useState(false);
  const [coveringEnd, setCoveringEnd] = useState(false);

  useEffect(() => {
    const hero = document.getElementById(heroId);
    if (!hero || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setPastHero(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
    });
    observer.observe(hero);
    return () => observer.disconnect();
  }, [heroId]);

  useEffect(() => {
    const targets = hideIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (targets.length === 0 || typeof IntersectionObserver === "undefined") return;
    const visible = new Set<Element>();
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target);
        else visible.delete(entry.target);
      }
      setCoveringEnd(visible.size > 0);
    });
    for (const el of targets) observer.observe(el);
    return () => observer.disconnect();
    // hideIds é uma lista estática de ids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hideIds.join(",")]);

  return pastHero && !coveringEnd;
}
