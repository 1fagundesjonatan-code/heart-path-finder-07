import { createServerFn } from "@tanstack/react-start";
import { requireRole } from "@/features/auth/functions/require-role";
import { saveSpecialtySchema, setSpecialtyActiveSchema } from "../schemas";
import { slugFromLabel } from "../slug";
import type { ActionResult, Specialty } from "../types";

const LIST_LIMIT = 200;
const GENERIC = "Não foi possível concluir a ação. Tente de novo.";

export const listSpecialtiesFn = createServerFn({ method: "GET" })
  .middleware([requireRole(["admin", "collaborator"])])
  .handler(async ({ context }): Promise<Specialty[]> => {
    const { data, error } = await context.supabase
      .from("specialties")
      .select("id, slug, label, active")
      .order("label")
      .limit(LIST_LIMIT);
    if (error) {
      console.error("listSpecialties: falha", { code: error.code });
      throw new Error("Não foi possível listar as especialidades.", { cause: error });
    }
    return data;
  });

/** Cria (slug gerado aqui, imutável) ou renomeia o rótulo. */
export const saveSpecialtyFn = createServerFn({ method: "POST" })
  .middleware([requireRole(["admin"])])
  .inputValidator((data: unknown) => saveSpecialtySchema.parse(data))
  .handler(async ({ data, context }): Promise<ActionResult> => {
    if (data.id) {
      const { error, count } = await context.supabase
        .from("specialties")
        .update({ label: data.label }, { count: "exact" })
        .eq("id", data.id);
      if (error) {
        console.error("saveSpecialty: falha ao renomear", { code: error.code });
        return { ok: false, message: GENERIC };
      }
      return count ? { ok: true } : { ok: false, message: "Especialidade não encontrada." };
    }

    const slug = slugFromLabel(data.label);
    if (!slug) return { ok: false, message: "Use letras ou números no nome." };
    const { error } = await context.supabase
      .from("specialties")
      .insert({ slug, label: data.label });
    if (!error) return { ok: true };
    if (error.code === "23505") {
      return { ok: false, message: "Já existe uma especialidade com esse nome." };
    }
    console.error("saveSpecialty: falha ao criar", { code: error.code });
    return { ok: false, message: GENERIC };
  });

export const setSpecialtyActiveFn = createServerFn({ method: "POST" })
  .middleware([requireRole(["admin"])])
  .inputValidator((data: unknown) => setSpecialtyActiveSchema.parse(data))
  .handler(async ({ data, context }): Promise<ActionResult> => {
    const { error, count } = await context.supabase
      .from("specialties")
      .update({ active: data.active }, { count: "exact" })
      .eq("id", data.id);
    if (error) {
      console.error("setSpecialtyActive: falha", { code: error.code });
      return { ok: false, message: GENERIC };
    }
    return count ? { ok: true } : { ok: false, message: "Especialidade não encontrada." };
  });
