import { Pool } from "pg";
import { runPyniteMigrations } from "./pynite-migrations.mjs";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required; refusing to guess a database target");
const pool = new Pool({
  connectionString,
  max: 1,
  ssl: process.env.PGSSL === "disable" ? false : undefined,
  connectionTimeoutMillis: 10_000,
  statement_timeout: 30_000,
  application_name: "spatial-home-studio-migrations",
});
try {
  const result = await runPyniteMigrations(pool);
  process.stdout.write(JSON.stringify(result) + String.fromCharCode(10));
} finally {
  await pool.end();
}
