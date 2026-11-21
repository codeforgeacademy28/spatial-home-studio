function parseJson(value) {
  if (typeof value !== "string") return value;
  return JSON.parse(value);
}

function mapRow(row) {
  if (!row) return null;
  return {
    id: row.job_id,
    status: row.status,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    startedAt: row.started_at instanceof Date ? row.started_at.toISOString() : row.started_at,
    finishedAt: row.finished_at instanceof Date ? row.finished_at.toISOString() : row.finished_at,
    inputSha256: row.input_sha256,
    envelope: parseJson(row.envelope),
    result: parseJson(row.result),
    error: parseJson(row.error),
  };
}

/**
 * Durable execution records for the isolated PyNite service.
 * The queue itself remains single-process; recoverInterrupted() converts
 * abandoned queued/running records to terminal failures after a restart.
 */
export function createPostgresPyniteExecutionJobStore({ pool } = {}) {
  if (!pool || typeof pool.query !== "function") {
    throw new Error("A PostgreSQL-compatible pool with query() is required");
  }

  return Object.freeze({
    async create(job) {
      const result = await pool.query(
        `INSERT INTO pynite_execution_jobs
          (job_id, status, created_at, input_sha256, envelope)
         VALUES ($1, 'queued', $2, $3, $4::jsonb)
         RETURNING job_id`,
        [job.id, job.createdAt, job.inputSha256, JSON.stringify(job.envelope)],
      );
      if (result.rowCount !== 1) throw new Error("Durable execution job was not created");
    },

    async update(id, patch) {
      const allowed = new Set(["status", "startedAt", "finishedAt", "result", "error"]);
      for (const key of Object.keys(patch)) {
        if (!allowed.has(key)) throw new Error("Unsupported durable job field: " + key);
      }
      const result = await pool.query(
        `UPDATE pynite_execution_jobs SET
          status = COALESCE($2, status),
          started_at = COALESCE($3, started_at),
          finished_at = COALESCE($4, finished_at),
          result = CASE WHEN $5::boolean THEN $6::jsonb ELSE result END,
          error = CASE WHEN $7::boolean THEN $8::jsonb ELSE error END,
          updated_at = NOW()
         WHERE job_id = $1
         RETURNING job_id`,
        [
          id,
          patch.status ?? null,
          patch.startedAt ?? null,
          patch.finishedAt ?? null,
          Object.hasOwn(patch, "result"), patch.result == null ? null : JSON.stringify(patch.result),
          Object.hasOwn(patch, "error"), patch.error == null ? null : JSON.stringify(patch.error),
        ],
      );
      if (result.rowCount !== 1) throw new Error("Durable execution job does not exist");
    },

    async get(id) {
      const result = await pool.query(
        `SELECT job_id, status, created_at, started_at, finished_at,
                input_sha256, envelope, result, error
           FROM pynite_execution_jobs WHERE job_id = $1`,
        [id],
      );
      return mapRow(result.rows?.[0]);
    },


    async pruneTerminal({ olderThanDays = 30, limit = 500 } = {}) {
      if (!Number.isSafeInteger(olderThanDays) || olderThanDays < 1 || olderThanDays > 3650) throw new Error("olderThanDays must be between 1 and 3650");
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 10_000) throw new Error("limit must be between 1 and 10000");
      const result = await pool.query(
        `WITH expired AS MATERIALIZED (
           SELECT job_id
             FROM pynite_execution_jobs
            WHERE status IN ('completed', 'failed', 'cancelled', 'timed_out')
              AND finished_at < NOW() - ($1 * INTERVAL '1 day')
            ORDER BY finished_at, job_id
            FOR UPDATE SKIP LOCKED
            LIMIT $2
         ),
         deleted_ownership AS (
           DELETE FROM pynite_analysis_jobs
            WHERE job_id IN (SELECT job_id FROM expired)
            RETURNING job_id
         ),
         deleted_execution AS (
           DELETE FROM pynite_execution_jobs AS job
            USING expired
            WHERE job.job_id = expired.job_id
            RETURNING job.job_id
         )
         SELECT COUNT(*)::integer AS deleted_count FROM deleted_execution`,
        [olderThanDays, limit],
      );
      return Number(result.rows?.[0]?.deleted_count ?? 0);
    },

    async recoverInterrupted() {
      const result = await pool.query(
        `UPDATE pynite_execution_jobs
            SET status = 'failed',
                error = '{"code":"WORKER_RESTARTED","message":"The worker process restarted before this job reached a terminal state; resubmit the analysis."}'::jsonb,
                finished_at = NOW(),
                updated_at = NOW()
          WHERE status IN ('queued', 'running')
          RETURNING job_id`,
      );
      return result.rowCount ?? result.rows?.length ?? 0;
    },
  });
}
