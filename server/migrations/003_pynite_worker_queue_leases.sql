ALTER TABLE pynite_execution_jobs
  ADD COLUMN IF NOT EXISTS claimed_by TEXT,
  ADD COLUMN IF NOT EXISTS claim_token UUID,
  ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS attempt_count INTEGER NOT NULL DEFAULT 0
    CHECK (attempt_count >= 0);

CREATE INDEX IF NOT EXISTS pynite_execution_jobs_claim_idx
  ON pynite_execution_jobs (created_at, job_id)
  WHERE status = 'queued';

CREATE INDEX IF NOT EXISTS pynite_execution_jobs_lease_idx
  ON pynite_execution_jobs (lease_expires_at)
  WHERE status = 'running';
