# PyNite worker deployment and operations

This repository now has two process roles. The API service accepts durable jobs; independent worker processes claim them from PostgreSQL. Do not run the API service in local-dispatch mode in a multi-replica deployment.

## Required environment

- PostgreSQL 15+ with TLS and a dedicated least-privilege role.
- Apply migrations in order: `001_pynite_analysis_jobs.sql`, `002_pynite_execution_jobs.sql`, `003_pynite_worker_queue_leases.sql`, `004_pynite_execution_retention.sql`.
- Build and publish the worker image with the manual workflow `.github/workflows/pynite-image.yml`. Verify the Trivy report and GitHub provenance attestation. Deploy by immutable image digest, never the mutable `:3.2.1` tag.
- The image build checks out the immutable PyNite source revision `88787712a4b0ff2269d266dbef75612e7f8802a9`.
- API and worker processes need the same PostgreSQL database. Only the API process needs the private solver-service bearer token. Never expose it to browser code.
- Keep API and worker network policies separate. The solver container itself runs with network disabled, read-only root, non-root UID, dropped Linux capabilities and bounded resources.

## Worker process contract

`createPyniteWorkerRunner` runs independently of the HTTP API. Each process uses a unique worker ID, polls PostgreSQL, claims with `FOR UPDATE SKIP LOCKED`, renews a random fencing-token lease, and persists terminal output only while the lease remains valid. Multiple replicas can safely compete for work. Lease expiry is a terminal `WORKER_LEASE_EXPIRED` failure; do not automatically retry ambiguous solver execution. The API service must be constructed with `externalWorkers: true` and the PostgreSQL lease queue. In this mode it does not run a local dispatcher and cancellation clears the claim token so the worker cannot commit a stale result.

The host must provide a trusted isolated executor to the runner. Use the digest-pinned worker image and the existing Docker isolation policy. Do not inject user-controlled image names, shell arguments or arbitrary container options.

## Database migration and integration verification

Before enabling traffic:
1. Take a restorable backup and verify restore in a staging database.
2. Apply migrations 001–004 using the deployment's migration runner.
3. Verify the resulting schema and partial indexes using the migration SQL.
4. In staging, submit multiple jobs concurrently from at least two API clients and at least two worker processes. Assert each job has one claim token/attempt at a time and each completed result has the matching input hash.
5. Kill a worker during execution. Confirm its lease expires, the job becomes an explicit terminal failure and no stale worker can overwrite it.
6. Cancel both queued and running jobs from the API; verify they become terminal and no result can subsequently be committed.
7. Run retention pruning with a bounded batch; verify only terminal rows older than the configured retention period are deleted. Retention currently defaults to 30 days and the store method is explicit; schedule it with the deployment's job scheduler.
8. Verify monitoring for queue age/depth, active leases, expired leases, failures, timeouts, cancellation, worker heartbeats and PostgreSQL saturation.

**No live migration or PostgreSQL integration test has been run from this repository session.** Do not claim deployment until the staging checklist has been completed and recorded.

## Identity and project adapter

The application gateway intentionally accepts injected `resolvePrincipal`, `authorizeProject` and `buildAuthorizedPlan` adapters. This repository does not identify the production identity provider, session mechanism, tenant schema or project persistence service. The deployment must implement those adapters using the existing server-side identity/session validation and project ACL system. Do not trust browser-supplied project models or bearer tokens. The browser client in `src/domain/structural-analysis-client.ts` sends only a project ID and explicit load-case/combination selection to same-origin routes; the server must rebuild the solver plan from authorized persisted project data.

## Frontend integration

Use `createStructuralAnalysisClient` for submit/get/cancel. Poll the same-origin job endpoint with bounded exponential backoff while status is queued/running; stop on completed/failed/cancelled/timed_out/stale, on unmount, or after a finite deadline. Display solver provenance, input hash, warnings and the explicit non-certification notice. Do not display analysis output as a construction approval. The API client is implemented and tested at the module level; it is not yet mounted into the editor UI because the app currently has no configured same-origin server route or production project/auth adapter.

## Image supply chain and deployment

The manual image workflow builds the image, emits BuildKit SBOM/provenance, scans the published digest for HIGH/CRITICAL vulnerabilities, and creates a GitHub build-provenance attestation. Publish only from a trusted repository workflow identity. Verify the attestation and scan output before deployment. The image build is a definition, not evidence of a successful build or deployed service. Runtime deployment, registry access, secrets, network policies, backups and alerting are owned by the target environment.

## Retention and privacy

`pruneTerminal({ olderThanDays, limit })` deletes terminal execution rows and matching ownership/audit rows using bounded batches and `SKIP LOCKED`. It defaults to 30 days when invoked without options. Do not delete queued/running jobs. Align retention with contractual, audit and privacy requirements before enabling scheduled pruning. The pruning operation removes matching ownership rows in the same SQL statement; preserve any separately exported audit records according to the organization's retention policy.


## Repository migration runner and integration test

The repository includes `server/pynite-migrations.mjs` and `server/migrate.mjs`. The runner acquires a PostgreSQL advisory lock, applies numbered SQL migrations in lexical order, commits each migration transactionally, records SHA-256 checksums, and refuses modified content for an already-applied migration.

Run it only against an explicitly approved target after a restorable backup:

```sh
npm install --no-save pg@8
DATABASE_URL="$APPROVED_STAGING_DATABASE_URL" node server/migrate.mjs
```

The CLI requires `DATABASE_URL`, uses a single connection, and does not guess a target. Review the exact environment and database identity before execution. Do not run it against production as part of an unreviewed CI job.

The opt-in integration suite is `server/pynite-postgres.integration.test.mjs`. It uses a dedicated disposable database supplied through `PYNITE_TEST_DATABASE_URL`; it applies the migrations and tests simultaneous claims from independent queue adapters, stale fencing tokens, cancellation of running and queued jobs, expired-lease recovery and terminal retention. The Actions job runs only when the repository secret `PYNITE_TEST_DATABASE_URL` is configured. Use a dedicated disposable database with permission to create tables; never use a production database. Until this job has executed successfully, live PostgreSQL verification remains open.
