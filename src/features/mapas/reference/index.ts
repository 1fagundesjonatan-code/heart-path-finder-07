import { arrowsFor, type Arrows } from "@/features/mapas/reference/arrows";
import { localize, type Gender, type Localized } from "@/features/mapas/reference/gender";
import {
  typeContentSchema,
  type TypeContent,
  type TypeNumber,
} from "@/features/mapas/reference/schema";
import { type1 } from "@/features/mapas/reference/types/type-1";
import { type2 } from "@/features/mapas/reference/types/type-2";
import { type3 } from "@/features/mapas/reference/types/type-3";
import { type4 } from "@/features/mapas/reference/types/type-4";
import { type5 } from "@/features/mapas/reference/types/type-5";
import { type6 } from "@/features/mapas/reference/types/type-6";
import { type7 } from "@/features/mapas/reference/types/type-7";
import { type8 } from "@/features/mapas/reference/types/type-8";
import { type9 } from "@/features/mapas/reference/types/type-9";

/** Sobe a cada mudança de texto das fichas; gravada em cada versão de mapa (ADR 0020). */
export const REFERENCE_VERSION = "2026-12-v2";

export const FIXED_VIRTUE_PATH_PHRASE =
  "A virtude não se conquista à força. Ela aparece quando você percebe a paixão em ação e escolhe outra resposta.";

const CONTENT: Record<TypeNumber, TypeContent> = {
  1: type1,
  2: type2,
  3: type3,
  4: type4,
  5: type5,
  6: type6,
  7: type7,
  8: type8,
  9: type9,
};

type DeepReadonly<T> = T extends string | number | boolean
  ? T
  : T extends readonly unknown[]
    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : { readonly [K in keyof T]: DeepReadonly<T[K]> };

export type TypeReference = DeepReadonly<TypeContent & { arrows: Arrows }>;

function deepFreeze<T extends object>(value: T): T {
  for (const item of Object.values(value)) {
    if (typeof item === "object" && item !== null) deepFreeze(item);
  }
  return Object.freeze(value);
}

const cache = new Map<TypeNumber, TypeReference>();

export function getTypeReference(type: TypeNumber): TypeReference {
  const cached = cache.get(type);
  if (cached) return cached;
  const content = typeContentSchema.parse(CONTENT[type]);
  const reference: TypeReference = deepFreeze({ ...content, arrows: arrowsFor(type) });
  cache.set(type, reference);
  return reference;
}

export type LocalizedTypeReference = Localized<TypeReference>;

/** Ficha do tipo já no gênero da pessoa: todo `{ m, f }` vira string. */
export function getLocalizedTypeReference(
  type: TypeNumber,
  gender: Gender,
): LocalizedTypeReference {
  return localize(getTypeReference(type), gender);
}

export { arrowsFor } from "@/features/mapas/reference/arrows";
export { symbolGeometry } from "@/features/mapas/reference/symbol-geometry";
export { TYPE_NUMBERS, type TypeNumber } from "@/features/mapas/reference/schema";
export { GENDERS, type Gender, type GenderedText } from "@/features/mapas/reference/gender";
