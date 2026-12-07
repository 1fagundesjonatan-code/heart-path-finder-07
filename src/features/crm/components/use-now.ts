import { useEffect, useState } from "react";

/** Relógio que reavalia tempos relativos ("há 3 min", "respondendo") sem esperar um refetch. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
