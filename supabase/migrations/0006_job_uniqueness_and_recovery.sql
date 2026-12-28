-- 0006: Atomic duplicate active-job prevention and stale-job crash recovery indexes.

-- Enforce at most one active (queued or processing) knowledge job per document at the database level.
-- Completed and failed jobs are excluded so full history is preserved and future re-syncs are never blocked.
CREATE UNIQUE INDEX IF NOT EXISTS knowledge_jobs_one_active_per_doc_idx
  ON knowledge_jobs (organization_id, document_id)
  WHERE status IN ('queued', 'processing');

-- Fast lookup for stale processing jobs during crash recovery sweeps.
CREATE INDEX IF NOT EXISTS knowledge_jobs_stale_processing_idx
  ON knowledge_jobs (status, started_at)
  WHERE status = 'processing';
