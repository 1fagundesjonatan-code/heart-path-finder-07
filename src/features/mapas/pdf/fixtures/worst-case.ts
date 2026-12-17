import { LIMITS, type PartidaData } from "@/features/mapas/pdf/partida-data";
import type { Gender } from "@/features/mapas/reference/gender";
import type { TypeNumber } from "@/features/mapas/reference/schema";

const FILLER =
  "Mariana mora em Mogi e muda de ideia mesmo assim, mas minha mãe morreu e mudou tudo para mim. ";

/** Texto realista (letras largas, palavras de tamanhos variados) com exatamente `max` caracteres, sem espaço nas pontas. */
function atLimit(max: number): string {
  const text = FILLER.repeat(Math.ceil(max / FILLER.length)).slice(0, max);
  return text.trimEnd().padEnd(max, "m");
}

/** Dados da pessoa no teto de cada campo: o pior caso de quebra de linha que o schema aceita. */
export function worstCaseFixture(type: TypeNumber, gender: Gender): PartidaData {
  return {
    name: "Maria Madalena Mendes Moreira".slice(0, LIMITS.name),
    deliveredAt: "2026-06-15",
    opensAt: "2026-12-15",
    questionsAnswered: 162,
    gender,
    type,
    intensities: {
      "1": 44,
      "2": 61,
      "3": 31,
      "4": 40,
      "5": 36,
      "6": 57,
      "7": 29,
      "8": 22,
      "9": 78,
    },
    state: "auto",
    quote: atLimit(LIMITS.quote),
    goal: atLimit(LIMITS.goal),
    areas: {
      relationship: atLimit(LIMITS.area),
      work: atLimit(LIMITS.area),
      money: atLimit(LIMITS.area),
      self: atLimit(LIMITS.area),
    },
    alertPersonal: atLimit(LIMITS.alertPersonal),
    firstSteps: [atLimit(LIMITS.step), atLimit(LIMITS.step), atLimit(LIMITS.step)],
  };
}
