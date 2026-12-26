-- WebAssist AI: initial schema. Embedding dimension (1536) must match the chosen model.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  plan_id text NOT NULL DEFAULT 'free',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE organization_members (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','admin','agent','viewer')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, user_id)
);
CREATE INDEX ON organization_members (user_id);

CREATE TABLE websites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  domain text NOT NULL,
  allowed_origins text[] NOT NULL DEFAULT '{}',
  public_key text UNIQUE NOT NULL DEFAULT ('wa_live_' || encode(gen_random_bytes(16),'hex')),
  settings jsonb NOT NULL DEFAULT '{}',
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, domain)
);

CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  website_id uuid NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  title text,
  source_type text NOT NULL CHECK (source_type IN ('url','pdf','docx','txt','faq')),
  source_uri text,
  content_hash text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','processing','indexed','failed','stale')),
  error text,
  version integer NOT NULL DEFAULT 1,
  last_synced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (website_id, source_uri)
);
CREATE INDEX ON documents (website_id, status);

CREATE TABLE knowledge_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  website_id uuid NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  document_version integer NOT NULL DEFAULT 1,
  content text NOT NULL,
  heading_path text,
  page_number integer,
  token_count integer,
  embedding vector(1536),
  embedding_model text,
  tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED,
  is_active boolean NOT NULL DEFAULT false,
  metadata jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX ON knowledge_chunks (organization_id, website_id, is_active);
CREATE INDEX ON knowledge_chunks USING gin (tsv);
CREATE INDEX ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  website_id uuid NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  visitor_id text,
  status text NOT NULL DEFAULT 'ai' CHECK (status IN ('ai','waiting_human','human','closed')),
  language text,
  consent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON conversations (organization_id, website_id, last_message_at DESC);

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('visitor','assistant','agent','system')),
  content text NOT NULL,
  sources jsonb NOT NULL DEFAULT '[]',
  confidence real,
  status text NOT NULL DEFAULT 'complete' CHECK (status IN ('complete','partial','failed')),
  latency_ms integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON messages (conversation_id, created_at);

CREATE TABLE usage_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  website_id uuid REFERENCES websites(id) ON DELETE SET NULL,
  message_id uuid,
  model text,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  cost_micros bigint NOT NULL DEFAULT 0,
  billable boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'ok',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON usage_events (organization_id, created_at);

CREATE TABLE unanswered_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  website_id uuid NOT NULL REFERENCES websites(id) ON DELETE CASCADE,
  conversation_id uuid REFERENCES conversations(id) ON DELETE SET NULL,
  question text NOT NULL,
  reason text NOT NULL CHECK (reason IN ('no_evidence','low_score','user_dislike')),
  cluster_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE,
  actor_id uuid,
  action text NOT NULL,
  resource text,
  metadata jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Row Level Security ----------
CREATE FUNCTION is_org_member(org uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM organization_members m WHERE m.organization_id = org AND m.user_id = auth.uid());
$$;

CREATE FUNCTION org_role(org uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.role FROM organization_members m WHERE m.organization_id = org AND m.user_id = auth.uid();
$$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['websites','documents','knowledge_chunks','conversations','messages',
                           'usage_events','unanswered_questions','audit_logs'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_read ON %I FOR SELECT USING (is_org_member(organization_id))', t);
  END LOOP;
END $$;

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
CREATE POLICY org_read ON organizations FOR SELECT USING (is_org_member(id));
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY member_read ON organization_members FOR SELECT USING (is_org_member(organization_id));

-- Writes from the dashboard: admins and owners manage websites and documents.
CREATE POLICY websites_write ON websites FOR ALL
  USING (org_role(organization_id) IN ('owner','admin'))
  WITH CHECK (org_role(organization_id) IN ('owner','admin'));
CREATE POLICY documents_write ON documents FOR ALL
  USING (org_role(organization_id) IN ('owner','admin','agent'))
  WITH CHECK (org_role(organization_id) IN ('owner','admin','agent'));
-- knowledge_chunks, usage_events, messages: written only by the server role (bypasses RLS).

-- ---------- Hybrid retrieval (tenant filter inside both CTEs) ----------
CREATE FUNCTION match_chunks(
  p_org uuid, p_website uuid, p_embedding vector(1536), p_query text, p_limit int DEFAULT 8
) RETURNS TABLE (id uuid, document_id uuid, content text, heading_path text, rrf double precision)
LANGUAGE sql STABLE AS $$
  WITH vec AS (
    SELECT c.id, row_number() OVER (ORDER BY c.embedding <=> p_embedding) AS rn
    FROM knowledge_chunks c
    WHERE c.organization_id = p_org AND c.website_id = p_website AND c.is_active
    ORDER BY c.embedding <=> p_embedding LIMIT 20
  ), kw AS (
    SELECT c.id, row_number() OVER (ORDER BY ts_rank_cd(c.tsv, plainto_tsquery('simple', p_query)) DESC) AS rn
    FROM knowledge_chunks c
    WHERE c.organization_id = p_org AND c.website_id = p_website AND c.is_active
      AND c.tsv @@ plainto_tsquery('simple', p_query)
    LIMIT 20
  )
  SELECT c.id, c.document_id, c.content, c.heading_path,
         COALESCE(1.0/(60+v.rn),0) + COALESCE(1.0/(60+k.rn),0) AS rrf
  FROM vec v FULL JOIN kw k USING (id)
  JOIN knowledge_chunks c ON c.id = COALESCE(v.id, k.id)
  WHERE c.organization_id = p_org AND c.website_id = p_website
  ORDER BY rrf DESC LIMIT p_limit;
$$;
