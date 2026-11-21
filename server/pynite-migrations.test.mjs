import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { runPyniteMigrations } from "./pynite-migrations.mjs";

function mockPool() {
  const applied = new Map();
  const calls = [];
  const client = {
    async query(sql, values = []) {
      calls.push({ sql, values });
      if (sql.includes("SELECT checksum_sha256 FROM spatial_schema_migrations")) {
        const checksum = applied.get(values[0]);
        return checksum ? { rowCount: 1, rows: [{ checksum_sha256: checksum }] } : { rowCount: 0, rows: [] };
      }
      if (sql.includes("INSERT INTO spatial_schema_migrations")) {
        applied.set(values[0], values[1]);
        return { rowCount: 1, rows: [] };
      }
      return { rowCount: 1, rows: [] };
    },
    release() { calls.push({ sql: "RELEASE" }); },
  };
  return { applied, calls, connect: async () => client };
}

test("applies migrations in lexical order once and records checksums", async t => {
  const directory = await mkdtemp(join(tmpdir(), "shs-migrations-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, "002_second.sql"), "SELECT 2;");
  await writeFile(join(directory, "001_first.sql"), "SELECT 1;");
  await writeFile(join(directory, "README.md"), "ignored");
  const pool = mockPool();
  const first = await runPyniteMigrations(pool, { directory });
  assert.deepEqual(first, { applied: ["001_first.sql", "002_second.sql"], checked: 2 });
  const second = await runPyniteMigrations(pool, { directory });
  assert.deepEqual(second, { applied: [], checked: 2 });
  assert.equal(pool.applied.size, 2);
  assert.ok(pool.calls.some(call => call.sql.includes("pg_advisory_lock")));
  assert.ok(pool.calls.some(call => call.sql.includes("pg_advisory_unlock")));
});

test("refuses checksum drift for an already-applied migration", async t => {
  const directory = await mkdtemp(join(tmpdir(), "shs-migration-drift-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, "001_first.sql");
  await writeFile(path, "SELECT 1;");
  const pool = mockPool();
  await runPyniteMigrations(pool, { directory });
  await writeFile(path, "SELECT 2;");
  await assert.rejects(runPyniteMigrations(pool, { directory }), /checksum changed/);
});
