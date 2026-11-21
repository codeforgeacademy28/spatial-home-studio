import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const migrationDirectory = join(dirname(fileURLToPath(import.meta.url)), "migrations");
const LOCK_KEY = "spatial-home-studio:pynite:migrations:v1";

export async function runPyniteMigrations(pool, { directory = migrationDirectory } = {}) {
  if (!pool || typeof pool.connect !== "function") throw new Error("A PostgreSQL pool with connect() is required");
  const client = await pool.connect();
  const applied = [];
  try {
    await client.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [LOCK_KEY]);
    await client.query(`CREATE TABLE IF NOT EXISTS spatial_schema_migrations (
      migration_id TEXT PRIMARY KEY,
      checksum_sha256 CHAR(64) NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    const files = (await readdir(directory)).filter(name => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)).sort();
    for (const name of files) {
      const sql = await readFile(join(directory, name), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const existing = await client.query("SELECT checksum_sha256 FROM spatial_schema_migrations WHERE migration_id = $1", [name]);
      if (existing.rowCount) {
        if (existing.rows[0].checksum_sha256.trim() !== checksum) throw new Error(`Applied migration checksum changed: ${name}`);
        continue;
      }
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO spatial_schema_migrations (migration_id, checksum_sha256) VALUES ($1, $2)", [name, checksum]);
        await client.query("COMMIT");
        applied.push(name);
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`Migration failed and was rolled back: ${name}: ${error.message}`, { cause: error });
      }
    }
    return { applied, checked: files.length };
  } finally {
    try { await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [LOCK_KEY]); }
    finally { client.release(); }
  }
}
