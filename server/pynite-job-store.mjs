import { randomUUID } from "node:crypto";

function mapRow(row) {
  if (!row) return null;
  return {
    id: row.job_id, subject: row.subject_id, projectId: row.project_id,
    selection: typeof row.selection === "string" ? JSON.parse(row.selection) : row.selection,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at,
    invalidated: Boolean(row.invalidated),
  };
}

/** PostgreSQL-backed durable ownership and invalidation store for gateway job receipts. */
export function createPostgresPyniteJobStore({ pool } = {}) {
  if (!pool || typeof pool.query !== "function") throw new Error("A PostgreSQL-compatible pool with query() is required");
  return Object.freeze({
    async create({ id, subject, projectId, selection, createdAt }) {
      if (typeof id !== "string" || typeof subject !== "string" || typeof projectId !== "string") throw new Error("Job ID, subject and project ID are required");
      const result = await pool.query("INSERT INTO pynite_analysis_jobs (job_id, subject_id, project_id, selection, created_at, invalidated) VALUES ($1, $2, $3, $4::jsonb, $5, FALSE) RETURNING job_id", [id, subject, projectId, JSON.stringify(selection), createdAt || new Date().toISOString()]);
      if (result.rowCount !== 1) throw new Error("Durable job ownership record was not created");
    },
    async get(id) {
      const result = await pool.query("SELECT job_id, subject_id, project_id, selection, created_at, invalidated FROM pynite_analysis_jobs WHERE job_id = $1", [id]);
      return mapRow(result.rows?.[0]);
    },
    async markStale(id) {
      const result = await pool.query("UPDATE pynite_analysis_jobs SET invalidated = TRUE WHERE job_id = $1 RETURNING job_id, subject_id, project_id, selection, created_at, invalidated", [id]);
      return mapRow(result.rows?.[0]);
    },
  });
}

export function createPyniteJobId() { return randomUUID(); }