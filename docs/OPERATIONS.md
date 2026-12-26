# Operations runbook

## Production prerequisites

- Use `DATA_STORE=postgres` with a managed, private PostgreSQL deployment.
- Configure a private Redis service with `REDIS_URL`; production API rate limits use Redis and fail closed when it is missing or unavailable.
- Apply every SQL migration before starting the application.
- Configure a random `SESSION_JWT_SECRET` of at least 32 characters through the deployment secret manager. Do not commit it or put it in a browser-visible variable.
- Do not enable `ALLOW_MEMORY_STORE` or the seeded demo session in production.
- Select `PAYMENT_PROVIDER` only after its adapter is included in the application and its server-side credentials are configured. The billing page reports missing or unsupported configuration; it never downloads provider code from a network or executes a supplied secret.
- bKash's [official tokenized checkout guide](https://developer.bka.sh/docs/tokenized-without-agreement.md) documents a one-time customer-approved payment; its [agreement flow](https://developer.bka.sh/docs/tokenized-with-agreement.md) requires the customer to enter their wallet PIN for each subsequent payment. Do not advertise unattended automatic renewals for this flow. bKash merchant credentials and sandbox tests are still required.
- Do not implement or enable Nagad checkout from unofficial examples. Use the merchant's current authorized API specification and sandbox credentials; those were not available during this implementation.

## PostgreSQL backup and restore

The application does not create or retain production backups itself. Configure the managed database's encrypted automated backups and point-in-time recovery according to the agreed recovery-point and recovery-time objectives.

For an additional manual backup from PowerShell:

```powershell
pg_dump "$env:DATABASE_URL" --format=custom --no-owner --no-acl --file="webassist-backup.dump"
```

Store the file encrypted, access-controlled, and outside the application host. Apply an explicit retention policy and verify backup completion.

Restore only into a separate, isolated recovery or staging database:

```powershell
pg_restore --clean --if-exists --no-owner --no-acl --dbname="$env:RESTORE_DATABASE_URL" "webassist-backup.dump"
```

After restore, apply any migrations that were not included in the snapshot, run tenant-isolation checks, and verify representative organizations, websites, conversations, and knowledge documents. Never test restore commands against the live production database.

## Incident and recovery checklist

1. Identify the affected deployment and preserve relevant logs without exposing visitor message contents unnecessarily.
2. Disable the affected integration or rotate the compromised secret through the secret manager.
3. Restore only after selecting the correct recovery point and an isolated target.
4. Verify tenant isolation and core chat/inbox workflows before switching traffic.
5. Record the incident, customer impact, and follow-up actions.

Backup scheduling, encryption, retention, alerting, and restore drills must be configured by the deployment operator; this repository does not claim those controls are active.
