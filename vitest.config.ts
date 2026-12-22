import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { legalDocsPlugin } from "./src/features/legal/vite-plugin.ts";

export default defineConfig({
  plugins: [legalDocsPlugin()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
