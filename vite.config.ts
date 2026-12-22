import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, loadEnv } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { assertAssessmentCardReady } from "./src/features/eneagrama/launch-readiness";

export default defineConfig(({ command, mode }) => {
  // VITE_* é gravado no bundle: o build recusa ligar o cartão com consentimento provisório.
  if (command === "build") {
    assertAssessmentCardReady({
      ...loadEnv(mode, process.cwd(), ["VITE_", "ASSESSMENT_"]),
      ...process.env,
    });
  }
  return {
    resolve: { dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-start"] },
    plugins: [
      tsconfigPaths(),
      tanstackStart({
        // Entry com wrapper de erro SSR (src/server.ts).
        server: { entry: "server" },
      }),
      viteReact(),
      tailwindcss(),
      // Nitro so no build: em dev o preset vercel tenta emular o runtime da Vercel e o SSR fica indisponivel.
      command === "build" &&
        nitro({
          preset: "vercel",
          vercel: { functions: { maxDuration: 300 } },
          // Áudios sem hash no nome: cache público de 7 dias, sem immutable, para poder trocar o arquivo.
          routeRules: {
            "/audio/eneagrama/**": {
              headers: { "cache-control": "public, max-age=604800, stale-while-revalidate=86400" },
            },
          },
        }),
    ],
  };
});
