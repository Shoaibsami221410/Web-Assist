-- 0002: fields used by the baseline app + retrieval that returns evidence strength for the fallback policy.

ALTER TABLE documents ADD COLUMN IF NOT EXISTS raw_text text;
ALTER TABLE documents ADD COLUMN IF NOT EXISTS chunk_count integer NOT NULL DEFAULT 0;
-- Note: UNIQUE (website_id, source_uri) already allows many FAQ/TXT rows with a NULL source_uri.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS feedback text CHECK (feedback IN ('up','down'));
ALTER TABLE unanswered_questions ADD COLUMN IF NOT EXISTS resolved boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS unanswered_open_idx ON unanswered_questions (organization_id, website_id) WHERE NOT resolved;
CREATE INDEX IF NOT EXISTS conversations_visitor_idx ON conversations (website_id, visitor_id);

-- Agents may reply and change conversation state from the dashboard (server still checks role).
CREATE POLICY conversations_write ON conversations FOR UPDATE
  USING (org_role(organization_id) IN ('owner','admin','agent'))
  WITH CHECK (org_role(organization_id) IN ('owner','admin','agent'));

-- Hybrid retrieval v2: same tenant filters, plus cosine similarity, keyword flag and source label so the
-- application can apply an evidence threshold and show citations.
CREATE OR REPLACE FUNCTION match_chunks_v2(
  p_org uuid, p_website uuid, p_embedding vector(1536), p_query text, p_limit int DEFAULT 8
) RETURNS TABLE (
  id uuid, document_id uuid, content text, heading_path text, source text,
  similarity double precision, keyword_match boolean, rrf double precision
)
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
         COALESCE(d.source_uri, d.title, 'Knowledge base') AS source,
         1 - (c.embedding <=> p_embedding) AS similarity,
         k.id IS NOT NULL AS keyword_match,
         COALESCE(1.0/(60+v.rn),0) + COALESCE(1.0/(60+k.rn),0) AS rrf
  FROM vec v FULL JOIN kw k USING (id)
  JOIN knowledge_chunks c ON c.id = COALESCE(v.id, k.id)
  JOIN documents d ON d.id = c.document_id AND d.organization_id = p_org
  WHERE c.organization_id = p_org AND c.website_id = p_website
  ORDER BY rrf DESC LIMIT p_limit;
$$;
