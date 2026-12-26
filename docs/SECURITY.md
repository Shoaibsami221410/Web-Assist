# Security

- Never send tenant secrets to the browser.
- Dashboard routes derive organization and role from the server session.
- Public keys identify websites; they do not authorize dashboard access.
- Zod validates route input.
- Private routes have role checks and in-memory rate limits.
- Postgres RLS remains enabled for tenant-owned tables.
- The memory store is rejected in production unless an explicit development flag is set.
- Knowledge fetches use the SSRF-safe URL guard and revalidate every redirect.
