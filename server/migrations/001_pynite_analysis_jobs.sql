CREATE TABLE IF NOT EXISTS pynite_analysis_jobs (
  job_id UUID PRIMARY KEY,
  subject_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  selection JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  invalidated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS pynite_analysis_jobs_subject_project_created_idx
  ON pynite_analysis_jobs (subject_id, project_id, created_at DESC);