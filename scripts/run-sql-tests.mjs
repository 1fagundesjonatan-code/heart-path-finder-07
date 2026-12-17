#!/usr/bin/env node
// Roda os testes SQL de supabase/tests/ num banco de STAGING. Cada teste e uma transacao que termina
// em rollback (nao deixa dados). Mostra cada "PASS ..." e para no primeiro "FAIL ...".
//
// Uso:
//   node scripts/run-sql-tests.mjs                       roda todos os *.test.sql
//   node scripts/run-sql-tests.mjs ai_safety_events      roda so os que contem esse trecho no nome
// Banco: STAGING_DATABASE_URL (ambiente ou .env). Nao aceita outro alvo: nunca rode contra producao.
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TESTS_DIR = join(ROOT, "supabase/tests");

try {
  process.loadEnvFile(join(ROOT, ".env"));
} catch {
  // sem .env: vale o ambiente
}
const url = process.env.STAGING_DATABASE_URL;
if (!url) {
  console.error("ERRO: STAGING_DATABASE_URL nao esta definida.");
  process.exit(1);
}
const filter = process.argv[2];
const files = readdirSync(TESTS_DIR)
  .filter((f) => f.endsWith(".test.sql") && (!filter || f.includes(filter)))
  .sort();
if (files.length === 0) {
  console.error("ERRO: nenhum teste encontrado.");
  process.exit(1);
}

const useSsl = !/sslmode=disable/.test(url) && !/@(localhost|127\.0\.0\.1)/.test(url);
const client = new pg.Client({
  connectionString: url,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
});
await client.connect();
let failed = 0;
for (const file of files) {
  const passes = [];
  const onNotice = (n) => {
    if (n.message.startsWith("PASS")) passes.push(n.message);
  };
  client.on("notice", onNotice);
  try {
    await client.query(readFileSync(join(TESTS_DIR, file), "utf8"));
    console.log(`OK     ${file}: ${passes.length} caso(s) PASS`);
  } catch (error) {
    failed++;
    await client.query("rollback").catch(() => {});
    console.log(`FALHOU ${file}: ${error instanceof Error ? error.message : String(error)}`);
    console.log(`       passou antes da falha: ${passes.length}`);
  } finally {
    client.off("notice", onNotice);
  }
}
await client.end();
console.log(
  failed === 0
    ? `Todos os ${files.length} arquivo(s) passaram.`
    : `${failed} de ${files.length} arquivo(s) falharam.`,
);
process.exit(failed === 0 ? 0 : 1);
