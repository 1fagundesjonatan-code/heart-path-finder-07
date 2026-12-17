export const GENDERS = ["m", "f"] as const;
export type Gender = (typeof GENDERS)[number];

/** Texto que muda com o gênero da pessoa: string única quando não muda, `{ m, f }` quando muda. */
export type GenderedText = string | { m: string; f: string };

/** Troca cada `{ m, f }` pela string do gênero escolhido, em qualquer profundidade. */
export type Localized<T> = T extends { m: string; f: string }
  ? string
  : T extends string
    ? T
    : T extends readonly unknown[]
      ? { [K in keyof T]: Localized<T[K]> }
      : T extends object
        ? { [K in keyof T]: Localized<T[K]> }
        : T;

export function isGenderedText(value: unknown): value is { m: string; f: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 2 && keys.includes("m") && keys.includes("f");
}

function localizeValue(value: unknown, gender: Gender): unknown {
  if (isGenderedText(value)) return value[gender];
  if (Array.isArray(value)) return value.map((item) => localizeValue(item, gender));
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, localizeValue(item, gender)]),
    );
  }
  return value;
}

export function localize<T>(value: T, gender: Gender): Localized<T> {
  return localizeValue(value, gender) as Localized<T>;
}
