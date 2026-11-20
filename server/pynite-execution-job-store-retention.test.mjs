import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresPyniteExecutionJobStore } from "./pynite-execution-job-store.mjs";

test("prunes only bounded terminal records older than the retention window", async () => {
  let call;
  const store = createPostgresPyniteExecutionJobStore({ pool: { async query(sql, values) {
    call = { sql, values };
    return { rowCount: 1, rows: [{ deleted_count: 3 }] };
  } } });
  assert.equal(await store.pruneTerminal({ olderThanDays: 45, limit: 100 }), 3);
  assert.match(call.sql, /status IN \('completed', 'failed', 'cancelled', 'timed_out'\)/);
  assert.match(call.sql, /finished_at < NOW\(\)/);
  assert.match(call.sql, /FOR UPDATE SKIP LOCKED/);
  assert.match(call.sql, /DELETE FROM pynite_analysis_jobs/);
  assert.match(call.sql, /DELETE FROM pynite_execution_jobs/);
  assert.deepEqual(call.values, [45, 100]);
});

test("rejects unbounded or unsafe retention parameters", async () => {
  const store = createPostgresPyniteExecutionJobStore({ pool: { async query() { return { rowCount: 0 }; } } });
  await assert.rejects(store.pruneTerminal({ olderThanDays: 0 }), /olderThanDays/);
  await assert.rejects(store.pruneTerminal({ limit: 10001 }), /limit/);
});
