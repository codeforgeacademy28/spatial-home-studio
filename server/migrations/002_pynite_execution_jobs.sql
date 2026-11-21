CREATE TABLE IF NOT EXISTS pynite_execution_jobs (
  job_id UUID PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled', 'timed_out')),
  created_at TIMESTAMPTZ NOT NULL,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  input_sha256 CHAR(64) NOT NULL CHECK (input_sha256 ~ '^[a-f0-9]{64}$'),
  envelope JSONB NOT NULL,
  result JSONB,
  error JSONB,
  CHECK ((status = 'completed') = (result IS NOT NULL)),
  CHECK ((status IN ('failed', 'timed_out')) = (error IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS pynite_execution_jobs_status_created_idx
  ON pynite_execution_jobs (status, created_at);

CREATE INDEX IF NOT EXISTS pynite_execution_jobs_created_idx
  ON pynite_execution_jobs (created_at);
