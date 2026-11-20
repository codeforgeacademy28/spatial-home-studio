import { randomUUID } from "node:crypto";

const TERMINAL = new Set(["completed", "failed", "cancelled", "timed_out"]);

/**
 * Atomic PostgreSQL queue primitives. A claim is exclusive across service
 * instances; every lease mutation is fenced by the unguessable claim token.
 * This module is deliberately separate from the current single-process
 * dispatcher until the service lifecycle is migrated to these primitives.
 */
export function createPostgresPyniteWorkerQueue({ pool } = {}) {
  if (!pool || typeof pool.query !== "function") throw new Error("A PostgreSQL-compatible pool with query() is required");

  return Object.freeze({
    async claimNext(workerId, leaseMs = 30_000) {
      if (typeof workerId !== "string" || !workerId.trim() || workerId.length > 200) throw new Error("A bounded workerId is required");
      if (!Number.isSafeInteger(leaseMs) || leaseMs < 5_000 || leaseMs > 300_000) throw new Error("leaseMs must be between 5000 and 300000");
      const token = randomUUID();
      const result = await pool.query(
        `WITH candidate AS (
           SELECT job_id
             FROM pynite_execution_jobs
            WHERE status = 'queued'
            ORDER BY created_at, job_id
            FOR UPDATE SKIP LOCKED
            LIMIT 1
         )
         UPDATE pynite_execution_jobs AS job
            SET status = 'running',
                claimed_by = $1,
                claim_token = $2::uuid,
                lease_expires_at = NOW() + ($3 * INTERVAL '1 millisecond'),
                attempt_count = attempt_count + 1,
                started_at = COALESCE(started_at, NOW()),
                updated_at = NOW()
           FROM candidate
          WHERE job.job_id = candidate.job_id
         RETURNING job.job_id, job.envelope, job.input_sha256, job.created_at,
                   job.attempt_count, job.claim_token, job.lease_expires_at`,
        [workerId.trim(), token, leaseMs],
      );
      const row = result.rows?.[0];
      return row ? {
        id: row.job_id,
        envelope: typeof row.envelope === "string" ? JSON.parse(row.envelope) : row.envelope,
        inputSha256: row.input_sha256,
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
        attempt: row.attempt_count,
        claimToken: row.claim_token,
        leaseExpiresAt: row.lease_expires_at instanceof Date ? row.lease_expires_at.toISOString() : row.lease_expires_at,
      } : null;
    },

    async renewLease(jobId, claimToken, leaseMs = 30_000) {
      if (!Number.isSafeInteger(leaseMs) || leaseMs < 5_000 || leaseMs > 300_000) throw new Error("leaseMs must be between 5000 and 300000");
      const result = await pool.query(
        `UPDATE pynite_execution_jobs
            SET lease_expires_at = NOW() + ($3 * INTERVAL '1 millisecond'), updated_at = NOW()
          WHERE job_id = $1 AND status = 'running' AND claim_token = $2::uuid
            AND lease_expires_at > NOW()
         RETURNING job_id`,
        [jobId, claimToken, leaseMs],
      );
      return result.rowCount === 1;
    },

    async finish(jobId, claimToken, { status, result: solverResult, error } = {}) {
      if (!TERMINAL.has(status)) throw new Error("A terminal job status is required");
      if (status === "completed" && (!solverResult || error)) throw new Error("Completed jobs require a result and cannot contain an error");
      if ((status === "failed" || status === "timed_out") && (!error || solverResult)) throw new Error("Failed jobs require an error and cannot contain a result");
      if ((status === "cancelled") && (solverResult || error)) throw new Error("Cancelled jobs cannot contain a result or error");
      const result = await pool.query(
        `UPDATE pynite_execution_jobs
            SET status = $3,
                result = CASE WHEN $4::boolean THEN $5::jsonb ELSE NULL END,
                error = CASE WHEN $6::boolean THEN $7::jsonb ELSE NULL END,
                finished_at = NOW(), updated_at = NOW(),
                claimed_by = NULL, claim_token = NULL, lease_expires_at = NULL
          WHERE job_id = $1 AND status = 'running' AND claim_token = $2::uuid
            AND lease_expires_at > NOW()
         RETURNING job_id`,
        [jobId, claimToken, status, status === "completed", solverResult ? JSON.stringify(solverResult) : null,
          status === "failed" || status === "timed_out", error ? JSON.stringify(error) : null],
      );
      return result.rowCount === 1;
    },

    async cancel(jobId) {
      const result = await pool.query(
        `UPDATE pynite_execution_jobs
            SET status = 'cancelled', finished_at = NOW(), updated_at = NOW(),
                claimed_by = NULL, claim_token = NULL, lease_expires_at = NULL,
                result = NULL, error = NULL
          WHERE job_id = $1 AND status IN ('queued', 'running')
         RETURNING job_id`,
        [jobId],
      );
      return result.rowCount === 1;
    },

    async failExpiredLeases() {
      const result = await pool.query(
        `UPDATE pynite_execution_jobs
            SET status = 'failed',
                error = '{"code":"WORKER_LEASE_EXPIRED","message":"Worker lease expired; outcome is unknown and the job must be resubmitted after inspection."}'::jsonb,
                finished_at = NOW(), updated_at = NOW(),
                claimed_by = NULL, claim_token = NULL, lease_expires_at = NULL
          WHERE status = 'running' AND lease_expires_at <= NOW()
         RETURNING job_id`,
      );
      return result.rowCount ?? result.rows?.length ?? 0;
    },
  });
}
