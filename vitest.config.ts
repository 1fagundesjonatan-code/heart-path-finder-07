import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Ambiente padrão: node. Teste de componente marca o arquivo com `// @vitest-environment jsdom`.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/test/setup.ts"],
  },
});
