export const VERSIONS_KEY = ["admin", "agent-versions"] as const;
export const versionKey = (id: number) => ["admin", "agent-version", id] as const;
export const KNOWLEDGE_KEY = ["admin", "knowledge-documents"] as const;
export const knowledgePreviewKey = (id: string) => ["admin", "knowledge-preview", id] as const;
