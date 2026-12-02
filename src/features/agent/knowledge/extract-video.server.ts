import { spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { transcribe } from "ai";
import { transcriptionModel } from "@/integrations/ai/provider.server";
import { IngestError, INGEST_MESSAGES } from "../domain/knowledge-ingest";
import {
  AUDIO_PART_EXTENSION,
  AUDIO_PART_PREFIX,
  AUDIO_SEGMENT_SECONDS,
  sortAudioParts,
} from "../domain/knowledge-media";

const FFMPEG_TIMEOUT_MS = 240_000;
const TRANSCRIBE_TIMEOUT_MS = 180_000;
const STDERR_TAIL_CHARS = 2_000;

// Import sob demanda: se o binario faltar no bundle, so o video falha, nao o servidor inteiro.
async function ffmpegPath(): Promise<string> {
  const { default: installer } = await import("@ffmpeg-installer/ffmpeg");
  return installer.path;
}

async function runFfmpeg(args: string[]): Promise<{ code: number | null; stderr: string }> {
  const binary = await ffmpegPath();
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, {
      stdio: ["ignore", "ignore", "pipe"],
      timeout: FFMPEG_TIMEOUT_MS,
      killSignal: "SIGKILL",
      windowsHide: true,
    });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString("utf8")).slice(-STDERR_TAIL_CHARS);
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stderr }));
  });
}

export type AudioPart = { name: string; bytes: Uint8Array };

/**
 * Converte o vídeo (MP4/MOV) em partes de áudio mono 16 kHz mp3 32 kbps de até 10 min.
 * Trabalha em `os.tmpdir()` e sempre apaga a pasta, mesmo em erro.
 */
export async function extractAudioParts(video: Uint8Array): Promise<AudioPart[]> {
  const dir = await mkdtemp(join(tmpdir(), "knowledge-video-"));
  try {
    const input = join(dir, "input");
    await writeFile(input, video);
    const { code, stderr } = await runFfmpeg([
      "-hide_banner",
      "-nostdin",
      "-y",
      "-i",
      input,
      "-vn",
      "-map",
      "0:a:0",
      "-ac",
      "1",
      "-ar",
      "16000",
      "-c:a",
      "libmp3lame",
      "-b:a",
      "32k",
      "-f",
      "segment",
      "-segment_time",
      String(AUDIO_SEGMENT_SECONDS),
      "-reset_timestamps",
      "1",
      join(dir, `${AUDIO_PART_PREFIX}%03d${AUDIO_PART_EXTENSION}`),
    ]);
    if (code !== 0) {
      console.error("extractAudioParts: ffmpeg falhou", { code });
      throw new IngestError(
        /matches no streams|does not contain any stream/i.test(stderr)
          ? INGEST_MESSAGES.noAudioTrack
          : INGEST_MESSAGES.unreadableVideo,
      );
    }
    const names = sortAudioParts(await readdir(dir));
    return await Promise.all(
      names.map(async (name) => ({ name, bytes: new Uint8Array(await readFile(join(dir, name))) })),
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function transcribeAudioPart(bytes: Uint8Array): Promise<string> {
  const { text } = await transcribe({
    model: transcriptionModel(),
    audio: bytes,
    abortSignal: AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS),
    providerOptions: { openai: { languages: ["pt"] } },
  });
  return text;
}
