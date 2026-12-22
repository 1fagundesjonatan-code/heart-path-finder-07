import { readdirSync } from "node:fs";
import { join } from "node:path";

/** Caminhos (com `/`) de todos os arquivos de `src/routes`, relativos a ela. Só para o guard de lançamento. */
export function listRouteFiles(cwd: string = process.cwd()): string[] {
  return readdirSync(join(cwd, "src", "routes"), { recursive: true, encoding: "utf8" }).map(
    (file) => file.split("\\").join("/"),
  );
}
