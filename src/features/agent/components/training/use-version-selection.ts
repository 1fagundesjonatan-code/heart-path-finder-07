import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { getAgentVersionFn, listAgentVersionsFn } from "../../functions/versions";
import { VERSIONS_KEY, versionKey } from "./queries";

/** Lista as versões e resolve a selecionada: escolha manual, depois rascunho (se pedido), ativa, primeira. */
export function useVersionSelection(prefer: "active" | "draft") {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const list = useQuery({ queryKey: VERSIONS_KEY, queryFn: () => listAgentVersionsFn() });
  const versions = list.data ?? [];
  const activeVersion = versions.find((v) => v.status === "active") ?? null;
  const draft = prefer === "draft" ? versions.find((v) => v.status === "draft") : undefined;
  const currentId =
    (versions.some((v) => v.id === selectedId) ? selectedId : null) ??
    draft?.id ??
    activeVersion?.id ??
    versions[0]?.id ??
    null;

  const detail = useQuery({
    queryKey: versionKey(currentId ?? 0),
    queryFn: () => getAgentVersionFn({ data: { id: currentId ?? 0 } }),
    enabled: currentId !== null,
  });

  return { list, versions, activeVersion, currentId, setSelectedId, detail };
}
