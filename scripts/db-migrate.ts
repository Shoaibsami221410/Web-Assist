import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

function loadDatabaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  for (const candidate of ["apps/dashboard/.env.local", ".env.local", ".env"]) {
    const full = resolve(process.cwd(), candidate);
    if (!existsSync(full)) continue;
    for (const line of readFileSync(full, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (key === "DATABASE_URL" && value) return value;
    }
  }
  throw new Error(
    "DATABASE_URL is not set. Add DATABASE_URL to apps/dashboard/.env.local or pass it in the environment.",
  );
}

async function main() {
  const checkOnly = process.argv.includes("--check");
  const url = loadDatabaseUrl();
  const isLocal = /^postgres(ql)?:\/\/[^/]*@(localhost|127\.0\.0\.1|\[::1\])/i.test(url);
  const sql = postgres(url, {
    max: 1,
    prepare: false,
    ...(isLocal ? {} : { ssl: "require" }),
  });

  try {
    const [{ version }] = await sql`SELECT version()`;
    console.log("Connected to Postgres:", String(version).split(",")[0]);

    if (!checkOnly) {
      await sql`
        CREATE TABLE IF NOT EXISTS public._webassist_migrations (
          name text PRIMARY KEY,
          applied_at timestamptz NOT NULL DEFAULT now()
        )
      `;
      const applied = new Set(
        (await sql<{ name: string }[]>`SELECT name FROM public._webassist_migrations`).map((r) => r.name),
      );

      const dir = resolve(process.cwd(), "supabase/migrations");
      const files = readdirSync(dir)
        .filter((f) => f.endsWith(".sql"))
        .sort();

      for (const file of files) {
        if (applied.has(file)) {
          console.log(`  [skip] ${file} (already applied)`);
          continue;
        }
        const sqlText = readFileSync(resolve(dir, file), "utf8");
        console.log(`  [apply] ${file}...`);
        await sql.begin(async (tx) => {
          await tx.unsafe(sqlText);
          await tx`INSERT INTO public._webassist_migrations (name) VALUES (${file})`;
        });
        console.log(`  [done] ${file}`);
      }
    }

    const [{ has_vector }] = await sql`
      SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector') AS has_vector
    `;
    const tables = await sql<{ table_name: string }[]>`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name
    `;
    const [{ has_match }] = await sql`
      SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'match_chunks_v2') AS has_match
    `;

    console.log("\nDatabase verification:");
    console.log(`  pgvector extension : ${has_vector ? "OK" : "MISSING"}`);
    console.log(`  match_chunks_v2()  : ${has_match ? "OK" : "MISSING"}`);
    console.log(`  public tables (${tables.length}) : ${tables.map((t) => t.table_name).join(", ")}`);

    if (!has_vector || !has_match) {
      process.exitCode = 1;
    } else {
      console.log("\nDatabase is ready. Set DATA_STORE=postgres in apps/dashboard/.env.local and restart.");
    }
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error("Database migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
