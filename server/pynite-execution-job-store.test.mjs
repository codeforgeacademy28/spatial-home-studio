import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresPyniteExecutionJobStore } from "./pynite-execution-job-store.mjs";

function fakePool(responses = []) {
  const calls = [];
  return {
    calls,
    async query(sql, values) {
      calls.push({ sql, values });
      return responses.shift() || { rowCount: 1, rows: [] };
    },
  };
}

test("requires a PostgreSQL-compatible pool", () => {
  assert.throws(() => createPostgresPyniteExecutionJobStore(), /pool/);
});

test("persists job envelope with parameterized values", async () => {
  const pool = fakePool([{ rowCount: 1, rows: [{ job_id: "job-1" }] }]);
  const store = createPostgresPyniteExecutionJobStore({ pool });
  const job = {
    id: "job-1",
    createdAt: "2026-11-20T12:00:00.000Z",
    inputSha256: "a".repeat(64),
    envelope: { protocolVersion: 1, plan: { units: "SI" } },
  };
  await store.create(job);
  assert.match(pool.calls[0].sql, /INSERT INTO pynite_execution_jobs/);
  assert.equal(pool.calls[0].values[0], "job-1");
  assert.equal(JSON.parse(pool.calls[0].values[3]).plan.units, "SI");
  assert.doesNotMatch(pool.calls[0].sql, /job-1/);
});

test("reads persisted records and parses JSON fields", async () => {
  const pool = fakePool([{
    rowCount: 1,
    rows: [{
      job_id: "job-2",
      status: "completed",
      created_at: new Date("2026-11-20T12:00:00.000Z"),
      started_at: null,
      finished_at: null,
      input_sha256: "b".repeat(64),
      envelope: '{"protocolVersion":1}',
      result: '{"status":"completed"}',
      error: null,
    }],
  }]);
  const store = createPostgresPyniteExecutionJobStore({ pool });
  const job = await store.get("job-2");
  assert.equal(job.id, "job-2");
  assert.equal(job.status, "completed");
  assert.deepEqual(job.envelope, { protocolVersion: 1 });
  assert.deepEqual(job.result, { status: "completed" });
  assert.equal(job.error, null);
});

test("recovers abandoned queued and running records as failed", async () => {
  const pool = fakePool([{ rowCount: 2, rows: [{ job_id: "a" }, { job_id: "b" }] }]);
  const store = createPostgresPyniteExecutionJobStore({ pool });
  assert.equal(await store.recoverInterrupted(), 2);
  assert.match(pool.calls[0].sql, /WHERE status IN \('queued', 'running'\)/);
  assert.match(pool.calls[0].sql, /WORKER_RESTARTED/);
});

test("rejects unsupported update fields and missing rows", async () => {
  const pool = fakePool([{ rowCount: 0, rows: [] }]);
  const store = createPostgresPyniteExecutionJobStore({ pool });
  await assert.rejects(store.update("job-3", { arbitrary: true }), /Unsupported/);
  await assert.rejects(store.update("job-3", { status: "failed" }), /does not exist/);
});
