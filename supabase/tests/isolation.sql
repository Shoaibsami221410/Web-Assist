-- Tenant isolation test. Fails (RAISE EXCEPTION) on any cross-tenant leak.
\set ON_ERROR_STOP on
GRANT USAGE ON SCHEMA public, auth TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public, auth TO authenticated;

INSERT INTO organizations (id, name) VALUES
 ('00000000-0000-0000-0000-0000000000a1','Org A'), ('00000000-0000-0000-0000-0000000000b1','Org B');
INSERT INTO organization_members VALUES
 ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-00000000000a','owner'),
 ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-00000000000b','owner'),
 ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-00000000000c','viewer');
INSERT INTO websites (id, organization_id, domain) VALUES
 ('00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a1','a.example'),
 ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b1','b.example');
INSERT INTO documents (id, organization_id, website_id, source_type) VALUES
 ('00000000-0000-0000-0000-0000000000a3','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','faq'),
 ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2','faq');
INSERT INTO knowledge_jobs (id, organization_id, website_id, document_id) VALUES
 ('00000000-0000-0000-0000-0000000000a4','00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a3'),
 ('00000000-0000-0000-0000-0000000000b4','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b3');
INSERT INTO knowledge_chunks (organization_id, website_id, document_id, content, embedding, is_active) VALUES
 ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a3',
  'Delivery outside Dhaka costs 120 taka', (SELECT array_fill(0.1::real, ARRAY[1536])::vector), true),
 ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000b3',
  'SECRET delivery policy of org B', (SELECT array_fill(0.1::real, ARRAY[1536])::vector), true);

-- 1. User A sees only org A rows.
SET ROLE authenticated; SET request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
DO $$ BEGIN
  IF (SELECT count(*) FROM knowledge_chunks WHERE content ILIKE '%org B%') <> 0 THEN RAISE EXCEPTION 'LEAK: A read B chunks'; END IF;
  IF (SELECT count(*) FROM knowledge_jobs) <> 1 THEN RAISE EXCEPTION 'LEAK: A read wrong jobs'; END IF;
  IF (SELECT count(*) FROM websites) <> 1 THEN RAISE EXCEPTION 'LEAK: A sees wrong websites'; END IF;
  IF (SELECT count(*) FROM organizations) <> 1 THEN RAISE EXCEPTION 'LEAK: A sees wrong orgs'; END IF;
END $$;

-- 2. User B cannot write into org A.
SET request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
DO $$ BEGIN
  BEGIN
    INSERT INTO knowledge_jobs (organization_id, website_id, document_id)
    VALUES ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2','00000000-0000-0000-0000-0000000000a3');
    RAISE EXCEPTION 'LEAK: B inserted a job into A';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL;
  END;
  BEGIN
    INSERT INTO websites (organization_id, domain) VALUES ('00000000-0000-0000-0000-0000000000a1','evil.example');
    RAISE EXCEPTION 'LEAK: B inserted into A';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL;
  END;
END $$;

-- 3. Viewer role cannot write.
SET request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
DO $$ BEGIN
  BEGIN
    INSERT INTO websites (organization_id, domain) VALUES ('00000000-0000-0000-0000-0000000000a1','viewer.example');
    RAISE EXCEPTION 'VIOLATION: viewer wrote a website';
  EXCEPTION WHEN insufficient_privilege OR check_violation THEN NULL;
  END;
END $$;

-- 4. Retrieval for org A / website A never returns org B content, even with B's text as the query.
RESET ROLE;
DO $$ DECLARE n int; BEGIN
  SELECT count(*) INTO n FROM match_chunks(
    '00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000a2',
    (SELECT array_fill(0.1::real, ARRAY[1536])::vector), 'SECRET delivery policy of org B') WHERE content ILIKE '%org B%';
  IF n <> 0 THEN RAISE EXCEPTION 'LEAK: retrieval crossed tenants'; END IF;
  -- And mismatched org/website pairs return nothing.
  SELECT count(*) INTO n FROM match_chunks(
    '00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b2',
    (SELECT array_fill(0.1::real, ARRAY[1536])::vector), 'delivery');
  IF n <> 0 THEN RAISE EXCEPTION 'LEAK: org/website mismatch returned rows'; END IF;
END $$;
SELECT 'ISOLATION TESTS PASSED' AS result;
