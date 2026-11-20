CREATE INDEX IF NOT EXISTS pynite_execution_jobs_terminal_retention_idx
  ON pynite_execution_jobs (finished_at, job_id)
  WHERE status IN ('completed', 'failed', 'cancelled', 'timed_out');
