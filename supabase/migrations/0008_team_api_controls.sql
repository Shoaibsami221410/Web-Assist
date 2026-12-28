-- 0008: Team invitations, scoped API keys, and Business advanced workspace controls.

CREATE TABLE IF NOT EXISTS team_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'agent', 'viewer')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked')),
  invited_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days')
);

CREATE UNIQUE INDEX IF NOT EXISTS team_invitations_pending_email_idx
  ON team_invitations (organization_id, lower(email))
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name text NOT NULL,
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  scopes text[] NOT NULL DEFAULT ARRAY['usage:read'],
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_keys_org_idx ON api_keys (organization_id, created_at DESC);

CREATE TABLE IF NOT EXISTS organization_controls (
  organization_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
  data_retention_days integer NOT NULL DEFAULT 90 CHECK (data_retention_days BETWEEN 7 AND 365),
  strict_origin_check boolean NOT NULL DEFAULT true,
  custom_rate_limit_per_min integer NOT NULL DEFAULT 60 CHECK (custom_rate_limit_per_min BETWEEN 10 AND 600),
  handover_webhook_url text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE team_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_controls ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'team_invitations' AND policyname = 'tenant_read_team_invitations'
  ) THEN
    CREATE POLICY tenant_read_team_invitations ON team_invitations
      FOR SELECT USING (
        EXISTS (
          SELECT 1 FROM organization_members m
          WHERE m.organization_id = team_invitations.organization_id AND m.user_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'api_keys' AND policyname = 'tenant_read_api_keys'
  ) THEN
    CREATE POLICY tenant_read_api_keys ON api_keys
      FOR SELECT USING (
        EXISTS (
          SELECT 1 FROM organization_members m
          WHERE m.organization_id = api_keys.organization_id AND m.user_id = auth.uid()
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'organization_controls' AND policyname = 'tenant_read_organization_controls'
  ) THEN
    CREATE POLICY tenant_read_organization_controls ON organization_controls
      FOR SELECT USING (
        EXISTS (
          SELECT 1 FROM organization_members m
          WHERE m.organization_id = organization_controls.organization_id AND m.user_id = auth.uid()
        )
      );
  END IF;
END $$;
