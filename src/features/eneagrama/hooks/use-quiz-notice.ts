import { useEffect, useRef, useState } from "react";
import { noticeForIndex } from "../domain/notices";

const NOTICE_DURATION_MS = 6000;

/**
 * Aviso discreto (marcos e microlembrete). Cada aviso aparece uma vez, some sozinho
 * e também ao mudar de afirmação.
 */
export function useQuizNotice(index: number, total: number): string {
  const [text, setText] = useState("");
  const seen = useRef<Set<string>>(new Set());
  const shownKey = useRef<string | null>(null);

  useEffect(() => {
    const notice = noticeForIndex(index, total);
    if (!notice) {
      shownKey.current = null;
      setText("");
      return;
    }
    // shownKey mantém o aviso visível se o efeito rodar de novo na mesma afirmação (StrictMode).
    if (shownKey.current !== notice.key) {
      if (seen.current.has(notice.key)) {
        shownKey.current = null;
        setText("");
        return;
      }
      seen.current.add(notice.key);
      shownKey.current = notice.key;
    }
    setText(notice.text);
    const timer = window.setTimeout(() => setText(""), NOTICE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [index, total]);

  return text;
}
