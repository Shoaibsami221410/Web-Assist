ALTER TABLE conversations ADD COLUMN IF NOT EXISTS handover_at timestamptz;
CREATE INDEX IF NOT EXISTS conversations_handover_idx ON conversations (organization_id, handover_at)
  WHERE handover_at IS NOT NULL;
