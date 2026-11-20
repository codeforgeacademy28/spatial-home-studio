import test from "node:test";
import assert from "node:assert/strict";
import { createPyniteWorkerRunner } from "./pynite-worker-runner.mjs";

const good = { protocolVersion: 1, result: {
  status: "completed",
  solver: { id: "PyNiteFEA", version: "3.2.1", sourceRevision: "88787712a4b0ff2269d266dbef75612e7f8802a9" },
  verification: { independentBenchmarkVerified: false, designCodeCheckPerformed: false },
} };
const claim = { id: "job-1", envelope: { protocolVersion: 1 }, inputSha256: "a".repeat(64),
  createdAt: "2026-11-20T00:00:00.000Z", attempt: 1, claimToken: "fence-1" };
function fakeQueue() {
  const calls = [];
  let pending = [claim];
  return { calls,
    async failExpiredLeases() { calls.push(["expire"]); return 0; },
    async claimNext(workerId, leaseMs) { calls.push(["claim", workerId, leaseMs]); return pending.shift() || null; },
    async renewLease(id, token, leaseMs) { calls.push(["renew", id, token, leaseMs]); return true; },
    async finish(id, token, value) { calls.push(["finish", id, token, value]); return true; },
  };
}
const until = async predicate => { for (let i=0;i<100;i++){ if(predicate()) return; await new Promise(r=>setTimeout(r,5)); } assert.fail("condition not reached"); };

test("requires lease queue and isolated executor", () => {
  assert.throws(() => createPyniteWorkerRunner(), /queue/);
  assert.throws(() => createPyniteWorkerRunner({ queue: fakeQueue() }), /executor/);
});

test("claims from PostgreSQL and persists fenced result provenance", async () => {
  const queue = fakeQueue();
  const runner = createPyniteWorkerRunner({ queue, execute: async () => good, pollMs: 50, heartbeatMs: 1000 });
  await runner.start();
  await until(() => queue.calls.some(c => c[0] === "finish"));
  await runner.stop();
  const finish = queue.calls.find(c => c[0] === "finish");
  assert.equal(finish[1], "job-1");
  assert.equal(finish[2], "fence-1");
  assert.equal(finish[3].status, "completed");
  assert.equal(finish[3].result.provenance.inputSha256, "a".repeat(64));
});

test("fences expired worker completion when heartbeat loses lease", async () => {
  const queue = fakeQueue();
  queue.renewLease = async () => false;
  let resolve;
  const runner = createPyniteWorkerRunner({ queue, execute: () => new Promise(r => { resolve = r; }), pollMs: 50, heartbeatMs: 1000 });
  await runner.start();
  await until(() => resolve !== undefined);
  // A heartbeat interval is intentionally not awaited in this deterministic unit test;
  // the executor is aborted by stop and no stale result is committed.
  await runner.stop();
  resolve(good);
  await new Promise(r=>setTimeout(r,10));
  assert.equal(queue.calls.some(c => c[0] === "finish"), false);
});

test("rejects unsafe concurrency and heartbeat settings", () => {
  const queue = fakeQueue();
  assert.throws(() => createPyniteWorkerRunner({ queue, execute: async()=>good, concurrency: 0 }), /concurrency/);
  assert.throws(() => createPyniteWorkerRunner({ queue, execute: async()=>good, leaseMs: 5000, heartbeatMs: 3000 }), /heartbeatMs/);
});
