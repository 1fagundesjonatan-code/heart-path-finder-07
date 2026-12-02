import { createBrowserUploadClient } from "@/integrations/supabase/browser-client";
import { describeUploadError } from "../../domain/upload-validation";
import { confirmUploadFn, createUploadFn, deleteDocumentFn } from "../../functions/knowledge-fns";

const BUCKET = "ai-knowledge";

export type UploadPhase = "preparing" | "uploading" | "confirming";

/** Registra o documento, envia o arquivo direto ao Storage por URL assinada e confirma. */
export async function uploadKnowledgeFile(
  input: { title: string; file: File },
  onPhase: (phase: UploadPhase) => void,
): Promise<void> {
  const { title, file } = input;
  onPhase("preparing");
  const created = await createUploadFn({
    data: { title, fileName: file.name, mimeType: file.type, sizeBytes: file.size },
  });

  onPhase("uploading");
  const { error } = await createBrowserUploadClient()
    .storage.from(BUCKET)
    .uploadToSignedUrl(created.path, created.token, file, { contentType: file.type });
  if (error) {
    await deleteDocumentFn({ data: { id: created.id } }).catch((cleanupError: unknown) => {
      console.error("knowledge upload: falha ao limpar documento órfão", {
        id: created.id,
        cleanupError,
      });
    });
    throw new Error(describeUploadError(error), { cause: error });
  }

  onPhase("confirming");
  await confirmUploadFn({ data: { id: created.id } });
}
