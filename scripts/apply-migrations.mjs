#!/usr/bin/env node
// Aplica as migrations de supabase/migrations/ num banco Postgres (Supabase), uma transacao por arquivo,
// e registra cada uma em supabase_migrations.schema_migrations (a mesma tabela da Supabase CLI,
// entao dar `supabase db push` depois nao reaplica nada).
//
// Uso (Node 22+, sem dependencia alem de `pg`):
//   node scripts/apply-migrations.mjs --status                 lista aplicadas e pendentes
//   node scripts/apply-migrations.mjs                          simulacao (dry-run): mostra o que seria aplicado
//   node scripts/apply-migrations.mjs --apply                  aplica as pendentes, em ordem
//   node scripts/apply-migrations.mjs --apply --until 20261208000200   aplica so ate essa versao
//   node scripts/apply-migrations.mjs --baseline 20261208000200        so REGISTRA ate essa versao, sem rodar
//                                                              (para banco cujas migrations foram coladas no SQL Editor)
//
// Banco: le STAGING_DATABASE_URL do ambiente ou do .env. Para outro alvo use --url-env NOME,
// mas qualquer nome diferente de STAGING_DATABASE_URL exige tambem --production
// (trava para nao rodar em producao por engano).
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MIGRATIONS_DIR = join(ROOT, "supabase/migrations");
const FILE_RE = /^(\d{14})_(.+)\.sql$/;

function parseArgs(argv) {
  const opts = {
    apply: false,
    status: false,
    baseline: null,
    until: null,
    urlEnv: "STAGING_DATABASE_URL",
    production: false,
    allowOutOfOrder: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--apply") opts.apply = true;
    else if (a === "--status") opts.status = true;
    else if (a === "--production") opts.production = true;
    else if (a === "--allow-out-of-order") opts.allowOutOfOrder = true;
    else if (a === "--baseline") opts.baseline = argv[++i];
    else if (a === "--until") opts.until = argv[++i];
    else if (a === "--url-env") opts.urlEnv = argv[++i];
    else fail(`argumento desconhecido: ${a}`);
  }
  for (const [flag, v] of [
    ["--baseline", opts.baseline],
    ["--until", opts.until],
  ]) {
    if (v !== null && !/^\d{14}$/.test(v ?? ""))
      fail(`${flag} precisa de uma versao de 14 digitos (ex.: 20261208000200)`);
  }
  return opts;
}

function fail(msg) {
  console.error(`ERRO: ${msg}`);
  process.exit(1);
}

function loadMigrations() {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((file) => {
      const m = FILE_RE.exec(file);
      if (!m) fail(`nome fora do padrao <14 digitos>_<nome>.sql: ${file}`);
      return {
        file,
        version: m[1],
        name: m[2],
        sql: readFileSync(join(MIGRATIONS_DIR, file), "utf8"),
      };
    });
}

// Cada arquivo roda na transacao do script. Os que ja trazem begin;/commit; proprios
// teriam o commit encerrando a transacao do script antes do registro: removemos so essas duas linhas.
function stripTransactionLines(sql) {
  return sql.replace(/^[ \t]*begin;[ \t]*\r?$/gim, "").replace(/^[ \t]*commit;[ \t]*\r?$/gim, "");
}

function resolveDatabaseUrl(opts) {
  if (opts.urlEnv !== "STAGING_DATABASE_URL" && !opts.production) {
    fail(
      `${opts.urlEnv} nao e o banco de staging. Se e producao mesmo, repita o comando com --production.`,
    );
  }
  try {
    process.loadEnvFile(join(ROOT, ".env"));
  } catch {
    // sem .env: vale o que ja estiver no ambiente
  }
  const url = process.env[opts.urlEnv];
  if (!url) fail(`${opts.urlEnv} nao esta definida (coloque no .env ou exporte no terminal).`);
  return url;
}

function describeTarget(url) {
  const u = new URL(url);
  return `${u.hostname}:${u.port || "5432"}${u.pathname}`; // sem usuario e sem senha
}

async function ensureRegistry(client) {
  await client.query("create schema if not exists supabase_migrations");
  await client.query(`create table if not exists supabase_migrations.schema_migrations (
    version text not null primary key, statements text[], name text)`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const url = resolveDatabaseUrl(opts);
  const migrations = loadMigrations();
  const useSsl = !/sslmode=disable/.test(url) && !/@(localhost|127\.0\.0\.1)/.test(url);
  const client = new pg.Client({
    connectionString: url,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
  });
  client.on("notice", (n) => {
    if (!/skipping$/.test(n.message)) console.log(`    aviso do banco: ${n.message}`);
  });
  await client.connect();
  console.log(`Banco: ${describeTarget(url)}  (${opts.urlEnv})`);
  try {
    // so cria o registro quando for gravar; leitura nao altera o banco
    const writing = opts.apply || opts.baseline !== null;
    if (writing) await ensureRegistry(client);
    const exists = (
      await client.query("select to_regclass('supabase_migrations.schema_migrations') as t")
    ).rows[0].t;
    const applied = new Set(
      exists
        ? (
            await client.query("select version from supabase_migrations.schema_migrations")
          ).rows.map((r) => r.version)
        : [],
    );
    const unknown = [...applied].filter((v) => !migrations.some((m) => m.version === v));
    if (unknown.length)
      console.log(`Atencao: registradas no banco mas sem arquivo aqui: ${unknown.join(", ")}`);

    if (opts.baseline !== null) {
      const todo = migrations.filter((m) => m.version <= opts.baseline && !applied.has(m.version));
      for (const m of todo) {
        await client.query(
          "insert into supabase_migrations.schema_migrations (version, name, statements) values ($1, $2, $3)",
          [m.version, m.name, [m.sql]],
        );
        console.log(`  registrada (sem executar): ${m.file}`);
      }
      console.log(`Baseline: ${todo.length} registrada(s). Nada foi executado.`);
      return;
    }

    const pending = migrations.filter(
      (m) => !applied.has(m.version) && (!opts.until || m.version <= opts.until),
    );
    const lastApplied = [...applied].sort().at(-1) ?? "";
    const outOfOrder = pending.filter((m) => m.version < lastApplied);

    if (opts.status || !opts.apply) {
      for (const m of migrations)
        console.log(`  ${applied.has(m.version) ? "aplicada " : "PENDENTE "} ${m.file}`);
      console.log(
        `Aplicadas: ${applied.size}. Pendentes${opts.until ? ` (ate ${opts.until})` : ""}: ${pending.length}.`,
      );
      if (outOfOrder.length)
        console.log(
          `FORA DE ORDEM (mais antigas que a ultima aplicada ${lastApplied}): ${outOfOrder.map((m) => m.version).join(", ")}`,
        );
      if (!opts.status)
        console.log("Simulacao (dry-run): nada foi executado. Use --apply para aplicar.");
      return;
    }

    if (outOfOrder.length && !opts.allowOutOfOrder) {
      fail(
        `ha migration pendente mais antiga que a ultima aplicada (${outOfOrder.map((m) => m.version).join(", ")}). Revise a ordem ou use --allow-out-of-order.`,
      );
    }
    if (pending.length === 0) {
      console.log("Nada a aplicar.");
      return;
    }
    for (const m of pending) {
      process.stdout.write(`  aplicando ${m.file} ... `);
      try {
        await client.query("begin");
        await client.query(stripTransactionLines(m.sql));
        await client.query(
          "insert into supabase_migrations.schema_migrations (version, name, statements) values ($1, $2, $3)",
          [m.version, m.name, [m.sql]],
        );
        await client.query("commit");
        console.log("ok");
      } catch (error) {
        await client.query("rollback").catch(() => {});
        console.log("FALHOU (revertida)");
        throw new Error(`${m.file}: ${error instanceof Error ? error.message : String(error)}`, {
          cause: error,
        });
      }
    }
    console.log(`Aplicadas agora: ${pending.length}.`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(`ERRO: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
