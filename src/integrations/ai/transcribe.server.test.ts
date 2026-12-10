import { beforeEach, describe, expect, test, vi } from "vitest";

const transcribeMock = vi.hoisted(() => vi.fn());
vi.mock("ai", () => ({ transcribe: transcribeMock }));
vi.mock("./openai.server", () => ({ transcriptionModel: () => "modelo-fake" }));

import { transcribeAudio } from "./transcribe.server";

beforeEach(() => {
  transcribeMock.mockReset();
});

describe("transcribeAudio", () => {
  test("devolve texto e duração, pedindo português", async () => {
    transcribeMock.mockResolvedValue({ text: "olá", durationInSeconds: 3.2 });
    const bytes = new Uint8Array([1, 2, 3]);

    await expect(transcribeAudio(bytes)).resolves.toEqual({ text: "olá", seconds: 3.2 });
    expect(transcribeMock).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "modelo-fake",
        audio: bytes,
        providerOptions: { openai: { languages: ["pt"] } },
      }),
    );
  });

  test("duração ausente vira null", async () => {
    transcribeMock.mockResolvedValue({ text: "oi", durationInSeconds: undefined });
    await expect(transcribeAudio(new Uint8Array([1]))).resolves.toEqual({
      text: "oi",
      seconds: null,
    });
  });

  test("erro do provedor sobe sem ser engolido", async () => {
    const failure = new Error("429");
    transcribeMock.mockImplementation(async () => {
      throw failure;
    });
    await expect(transcribeAudio(new Uint8Array([1]))).rejects.toBe(failure);
  });
});
