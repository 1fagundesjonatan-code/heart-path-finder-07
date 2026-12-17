import { z } from "zod";
import { GENDERS } from "@/features/mapas/reference/gender";
import { TYPE_NUMBERS, typeNumberSchema, type TypeNumber } from "@/features/mapas/reference/schema";

/** Tetos de caracteres dos textos da pessoa, calibrados no pior caso de layout (ADR 0019, item 5). */
export const LIMITS = {
  name: 24,
  quote: 120,
  goal: 120,
  area: 100,
  alertPersonal: 100,
  step: 70,
} as const;

const text = (max: number) => z.string().trim().min(1).max(max);

const intensitySchema = z.number().int().min(20).max(100);

const intensitiesSchema = z
  .record(z.string(), intensitySchema)
  .refine(
    (r) => TYPE_NUMBERS.every((n) => n in r) && Object.keys(r).length === 9,
    "9 tipos, de 1 a 9",
  );

export const AREA_KEYS = ["relationship", "work", "money", "self"] as const;
export type AreaKey = (typeof AREA_KEYS)[number];

export const AREA_LABELS: Record<AreaKey, string> = {
  relationship: "Casamento",
  work: "Trabalho",
  money: "Dinheiro",
  self: "Com você",
};

/** Dados da jornada que o Mapa de Partida consome. Tetos de caracteres calibrados no pior caso (ADR 0019, item 5). */
export const partidaDataSchema = z.object({
  name: text(LIMITS.name),
  deliveredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  opensAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  questionsAnswered: z.number().int().min(1).max(999),
  /** Como a pessoa prefere ser tratada: `f` (feminino) ou `m` (masculino). */
  gender: z.enum(GENDERS),
  type: typeNumberSchema,
  /** Intensidade de cada tipo, de 20 a 100 (piso 20, não somam 100). */
  intensities: intensitiesSchema,
  state: z.enum(["command", "auto", "conscious"]),
  quote: text(LIMITS.quote),
  goal: text(LIMITS.goal),
  areas: z.object({
    relationship: text(LIMITS.area),
    work: text(LIMITS.area),
    money: text(LIMITS.area),
    self: text(LIMITS.area),
  }),
  alertPersonal: text(LIMITS.alertPersonal),
  firstSteps: z.tuple([text(LIMITS.step), text(LIMITS.step), text(LIMITS.step)]),
});

export type PartidaData = z.infer<typeof partidaDataSchema>;

export type RankedType = { type: TypeNumber; intensity: number };

/** Do maior para o menor; empate pelo menor número do tipo. */
export function rankIntensities(intensities: PartidaData["intensities"]): RankedType[] {
  return TYPE_NUMBERS.map((type) => ({ type, intensity: intensities[String(type)] })).sort(
    (a, b) => b.intensity - a.intensity || a.type - b.type,
  );
}
