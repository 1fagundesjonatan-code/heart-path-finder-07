import { z } from "zod";

export const TYPE_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
export type TypeNumber = (typeof TYPE_NUMBERS)[number];

export const typeNumberSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
  z.literal(7),
  z.literal(8),
  z.literal(9),
]);

export const CENTERS = [
  "Inteligência Prática",
  "Inteligência Emocional",
  "Inteligência Racional",
] as const;

const text = (max: number) => z.string().trim().min(1).max(max);

/** Texto que muda com o gênero da pessoa: string única quando não muda, `{ m, f }` quando muda. */
const genderedText = (max: number) =>
  z.union([text(max), z.object({ m: text(max), f: text(max) }).strict()]);

const cardSchema = z.object({ term: genderedText(60), line: genderedText(200) }).strict();

const wingSchema = z
  .object({
    code: z.string().regex(/^[1-9]w[1-9]$/),
    description: genderedText(100),
  })
  .strict();

const subtypeSchema = z
  .object({
    instinct: z.enum(["Autopreservação", "Social", "Sexual"]),
    name: text(60),
    description: text(500),
    isCountertype: z.boolean(),
  })
  .strict();

export const typeContentSchema = z
  .object({
    number: typeNumberSchema,
    slug: text(40),
    officialName: text(30),
    center: z.enum(CENTERS),
    animal: text(20),
    cards: z
      .object({
        armor: cardSchema,
        desire: cardSchema,
        fear: cardSchema,
        virtue: cardSchema,
        passion: cardSchema,
        fixation: cardSchema,
        defense: cardSchema,
      })
      .strict(),
    virtueAlsoCalled: text(60).nullable(),
    arrowsGain: text(200),
    growthText: genderedText(400),
    stressText: genderedText(400),
    alertSignal: text(200),
    redFlag: genderedText(200),
    centralQuestion: text(200),
    states: z
      .object({
        command: genderedText(300),
        auto: genderedText(300),
        conscious: genderedText(300),
      })
      .strict(),
    wings: z.tuple([wingSchema, wingSchema]),
    subtypes: z
      .tuple([subtypeSchema, subtypeSchema, subtypeSchema])
      .refine((list) => list.filter((s) => s.isCountertype).length === 1, "exatamente 1 contratipo")
      .refine(
        (list) => new Set(list.map((s) => s.instinct)).size === 3,
        "os três instintos, sem repetir",
      ),
    practices: z.array(genderedText(260)).min(3).max(8),
    tone: z
      .object({
        summary: text(60),
        do: text(400),
        avoid: text(400),
        typicalPhrases: z.array(text(120)).min(1).max(8),
        message: text(200),
      })
      .strict(),
  })
  .strict();

export type TypeContent = z.infer<typeof typeContentSchema>;
