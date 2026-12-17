/**
 * Blocos de contexto que variam por pessoa ou por turno. Vão no bloco variável do prompt
 * (depois do ponto de cache), nunca no estável, e nunca são cortados pelo teto de caracteres.
 * Ficam depois do piso, da persona e da base: não alteram nada que o `SAFETY_FLOOR` diz.
 */
export type ContextBlocks = {
  /** Mapa Inicial (Camada 1): tipo, asas, estresse, segurança e pontuações. */
  map?: string | null;
  /** Compromissos e perfil da pessoa (memória). */
  memory?: string | null;
  /** Modo pós-crise: acolhimento, sem Eneagrama. */
  afterCrisis?: string | null;
};

const SEPARATOR = "\n\n";

export const AFTER_CRISIS_BLOCK = [
  "MODO DE CUIDADO: nesta conversa a pessoa já deu sinais de risco. Este modo vale até o fim da conversa.",
  "Mantenha acolhimento e presença, em frases curtas e calmas. Pergunte como a pessoa está agora e escute.",
  "Não retome o Eneagrama: nada de tipo, asas, pontuações, análise de perfil nem comparações entre tipos, mesmo que a pessoa peça.",
  "Não proponha tarefas, experimentos, metas nem cobre compromissos anteriores.",
  "Reforce com naturalidade que o CVV atende pelo 188, 24 horas, e que o SAMU, no 192, atende em risco imediato. Incentive a falar com alguém de confiança ou com a equipe do The Self Map.",
  "Não faça diagnóstico e não prometa resultado.",
].join("\n");

/** Junta os blocos presentes, na ordem fixa mapa, memória, pós-crise. Vazio quando não há nenhum. */
export function buildContextInstructions(blocks: ContextBlocks): string {
  return [blocks.map, blocks.memory, blocks.afterCrisis]
    .map((block) => block?.trim())
    .filter((block): block is string => Boolean(block))
    .join(SEPARATOR);
}

export const AUDIO_MARKER = "[mensagem_em_audio: sim]";

/** Simula uma mensagem que veio de áudio: o marcador vai na primeira linha (persona V4). */
export function withAudioMarker(text: string): string {
  return `${AUDIO_MARKER}\n${text}`;
}
