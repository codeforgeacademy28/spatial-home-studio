import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresPyniteJobStore } from "./pynite-job-store.mjs";

function fakePool() {
  const rows = new Map();
  return { rows, async query(sql, params) {
    if (sql.startsWith("INSERT")) {
      const [job_id, subject_id, project_id, selection, created_at] = params;
      if (rows.has(job_id)) throw new Error("duplicate key");
      rows.set(job_id, { job_id, subject_id, project_id, selection: JSON.parse(selection), created_at, invalidated: false });
      return { rowCount: 1, rows: [{ job_id }] };
    }
    if (sql.startsWith("SELECT")) return { rows: rows.has(params[0]) ? [structuredClone(rows.get(params[0]))] : [] };
    if (sql.startsWith("UPDATE")) {
      const row = rows.get(params[0]); if (!row) return { rows: [] }; row.invalidated = true; return { rows: [structuredClone(row)] };
    }
    throw new Error("Unexpected SQL");
  } };
}

test("persists ownership and stale state across independent adapter instances", async () => {
  const pool = fakePool(); const first = createPostgresPyniteJobStore({ pool });
  const id = "11111111-1111-4111-8111-111111111111";
  await first.create({ id, subject: "u1", projectId: "p1", selection: { kind: "load-case", id: "dead" } });
  const second = createPostgresPyniteJobStore({ pool }); const found = await second.get(id);
  assert.equal(found.subject, "u1"); assert.equal(found.projectId, "p1");
  assert.deepEqual(found.selection, { kind: "load-case", id: "dead" }); assert.equal(found.invalidated, false);
  assert.equal((await second.markStale(id)).invalidated, true);
  assert.equal((await first.get(id)).invalidated, true);
});

test("returns no record for an unknown job", async () => {
  const store = createPostgresPyniteJobStore({ pool: fakePool() });
  assert.equal(await store.get("22222222-2222-4222-8222-222222222222"), null);
  assert.equal(await store.markStale("22222222-2222-4222-8222-222222222222"), null);
});

test("fails closed when the database is unavailable", async () => {
  const store = createPostgresPyniteJobStore({ pool: { query: async () => { throw new Error("database offline"); } } });
  await assert.rejects(() => store.get("11111111-1111-4111-8111-111111111111"), /database offline/);
});

test("requires a PostgreSQL-compatible pool", () => { assert.throws(() => createPostgresPyniteJobStore(), /pool/); });