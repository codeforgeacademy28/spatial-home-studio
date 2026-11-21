import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createPostgresPyniteWorkerQueue } from "./pynite-worker-queue.mjs";
import { createPostgresPyniteExecutionJobStore } from "./pynite-execution-job-store.mjs";
import { runPyniteMigrations } from "./pynite-migrations.mjs";

const enabled = Boolean(process.env.PYNITE_TEST_DATABASE_URL);
test("PostgreSQL multi-worker claim, fencing, cancellation and retention", { skip: !enabled }, async t => {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: process.env.PYNITE_TEST_DATABASE_URL, max: 8, application_name: "shs-pynite-integration-test" });
  t.after(() => pool.end());
  await runPyniteMigrations(pool);
  const queueA = createPostgresPyniteWorkerQueue({ pool });
  const queueB = createPostgresPyniteWorkerQueue({ pool });
  const store = createPostgresPyniteExecutionJobStore({ pool });
  const id = randomUUID();
  const now = new Date().toISOString();
  const envelope = { protocolVersion: 1, plan: { fixture: "postgres-integration" } };
  await store.create({ id, createdAt: now, inputSha256: "a".repeat(64), envelope });

  const [claimA, claimB] = await Promise.all([
    queueA.claimNext("integration-worker-a", 10_000),
    queueB.claimNext("integration-worker-b", 10_000),
  ]);
  const claims = [claimA, claimB].filter(Boolean);
  assert.equal(claims.length, 1, "SKIP LOCKED must allow only one worker to claim a job");
  const claim = claims[0];
  assert.equal(claim.id, id);

  assert.equal(await queueB.finish(id, randomUUID(), { status: "cancelled" }), false, "wrong fencing token must not finish the job");
  assert.equal(await queueA.cancel(id), true, "cancellation must revoke the active lease");
  assert.equal(await queueB.finish(id, claim.claimToken, { status: "cancelled" }), false, "cancelled worker must be fenced out");
  assert.equal((await store.get(id)).status, "cancelled");

  const expiredId = randomUUID();
  await store.create({ id: expiredId, createdAt: now, inputSha256: "c".repeat(64), envelope });
  const expiredClaim = await queueB.claimNext("integration-worker-crash-simulation", 5_000);
  assert.equal(expiredClaim?.id, expiredId);
  await pool.query("UPDATE pynite_execution_jobs SET lease_expires_at = NOW() - INTERVAL '1 second' WHERE job_id = $1", [expiredId]);
  assert.equal(await queueA.failExpiredLeases(), 1, "an expired worker lease must be converted to an explicit terminal failure");
  assert.equal((await store.get(expiredId)).error?.code, "WORKER_LEASE_EXPIRED");
  assert.equal(await queueB.finish(expiredId, expiredClaim.claimToken, { status: "cancelled" }), false, "expired worker must not persist after lease recovery");

  const queuedId = randomUUID();
  await store.create({ id: queuedId, createdAt: now, inputSha256: "d".repeat(64), envelope });
  assert.equal(await queueA.cancel(queuedId), true, "queued jobs must be cancellable");
  assert.equal((await store.get(queuedId)).status, "cancelled");

  const retentionId = randomUUID();
  await store.create({ id: retentionId, createdAt: now, inputSha256: "b".repeat(64), envelope });
  await pool.query("INSERT INTO pynite_analysis_jobs (job_id, subject_id, project_id, selection) VALUES ($1, $2, $3, $4::jsonb)", [retentionId, "integration-subject", "integration-project", JSON.stringify({ kind: "load-case", id: "integration-case" })]);
  const retentionClaim = await queueA.claimNext("integration-worker-retention", 10_000);
  assert.equal(retentionClaim?.id, retentionId);
  assert.equal(await queueA.finish(retentionId, retentionClaim.claimToken, { status: "failed", error: { code: "TEST", message: "retention fixture" } }), true);
  await pool.query("UPDATE pynite_execution_jobs SET finished_at = NOW() - INTERVAL '31 days' WHERE job_id = $1", [retentionId]);
  assert.equal(await store.pruneTerminal({ olderThanDays: 30, limit: 10 }), 1);
  assert.equal(await store.get(retentionId), null);
  const ownership = await pool.query("SELECT job_id FROM pynite_analysis_jobs WHERE job_id = $1", [retentionId]);
  assert.equal(ownership.rowCount, 0, "retention must also purge the matching ownership record");
});
