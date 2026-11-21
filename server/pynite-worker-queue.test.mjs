import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresPyniteWorkerQueue } from "./pynite-worker-queue.mjs";

function fakePool(response = {}) {
  const calls = [];
  return { calls, async query(sql, values) { calls.push({ sql, values }); return response; } };
}

test("requires PostgreSQL pool", () => {
  assert.throws(() => createPostgresPyniteWorkerQueue(), /pool/);
});

test("claims one queued row atomically with SKIP LOCKED and a fencing token", async () => {
  const pool = fakePool({ rowCount: 1, rows: [{
    job_id: "job-1", envelope: '{"protocolVersion":1}', input_sha256: "a".repeat(64),
    created_at: new Date("2026-11-20T12:00:00Z"), attempt_count: 1,
    claim_token: "11111111-1111-4111-8111-111111111111",
    lease_expires_at: new Date("2026-11-20T12:01:00Z"),
  }] });
  const queue = createPostgresPyniteWorkerQueue({ pool });
  const claim = await queue.claimNext("worker-a", 60_000);
  assert.equal(claim.id, "job-1");
  assert.deepEqual(claim.envelope, { protocolVersion: 1 });
  assert.match(pool.calls[0].sql, /FOR UPDATE SKIP LOCKED/);
  assert.match(pool.calls[0].sql, /claim_token = \$2::uuid/);
  assert.equal(pool.calls[0].values[0], "worker-a");
});

test("returns null when no queued job is available", async () => {
  const queue = createPostgresPyniteWorkerQueue({ pool: fakePool({ rowCount: 0, rows: [] }) });
  assert.equal(await queue.claimNext("worker-b"), null);
});

test("renews only a live lease owned by its fencing token", async () => {
  const pool = fakePool({ rowCount: 0, rows: [] });
  const queue = createPostgresPyniteWorkerQueue({ pool });
  assert.equal(await queue.renewLease("job-1", "token"), false);
  assert.match(pool.calls[0].sql, /claim_token = \$2::uuid/);
  assert.match(pool.calls[0].sql, /lease_expires_at > NOW\(\)/);
});

test("finishes only while the claim token and lease remain valid", async () => {
  const pool = fakePool({ rowCount: 1, rows: [{ job_id: "job-1" }] });
  const queue = createPostgresPyniteWorkerQueue({ pool });
  assert.equal(await queue.finish("job-1", "token", { status: "completed", result: { status: "completed" } }), true);
  assert.match(pool.calls[0].sql, /status = 'running'/);
  assert.match(pool.calls[0].sql, /claim_token = \$2::uuid/);
  assert.match(pool.calls[0].sql, /lease_expires_at > NOW\(\)/);
  await assert.rejects(queue.finish("job-1", "token", { status: "queued" }), /terminal/);
});

test("expires abandoned leases as explicit failures instead of replaying unknown work", async () => {
  const pool = fakePool({ rowCount: 2, rows: [{ job_id: "a" }, { job_id: "b" }] });
  const queue = createPostgresPyniteWorkerQueue({ pool });
  assert.equal(await queue.failExpiredLeases(), 2);
  assert.match(pool.calls[0].sql, /WORKER_LEASE_EXPIRED/);
  assert.match(pool.calls[0].sql, /lease_expires_at <= NOW\(\)/);
});

test("rejects unsafe worker identity and lease bounds", async () => {
  const queue = createPostgresPyniteWorkerQueue({ pool: fakePool({ rowCount: 0, rows: [] }) });
  await assert.rejects(queue.claimNext(""), /workerId/);
  await assert.rejects(queue.claimNext("worker", 100), /leaseMs/);
});
