CREATE TABLE knowledge_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  website_id uuid NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','processing','completed','failed')),
  error text,
  queued_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz
);
CREATE INDEX knowledge_jobs_org_status_idx ON knowledge_jobs (organization_id, status);
ALTER TABLE knowledge_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON knowledge_jobs FOR SELECT USING (is_org_member(organization_id));
CREATE POLICY knowledge_jobs_write ON knowledge_jobs FOR ALL
  USING (org_role(organization_id) IN ('owner','admin','agent'))
  WITH CHECK (org_role(organization_id) IN ('owner','admin','agent'));
