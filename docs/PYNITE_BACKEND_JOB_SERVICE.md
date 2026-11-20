# PyNite backend job service

## Purpose and trust boundary

`server/pynite-job-service.mjs` is a standalone Node.js service boundary for the pinned PyNite JSON-lines worker. The browser must never execute Python, receive a Docker credential, or hold the service bearer token. A trusted application backend should authenticate the user, authorize access to a project/model, construct the canonical model plan, and call this service over a private network.

## API

All endpoints require `Authorization: Bearer <SHS_PYNITE_SERVICE_TOKEN>`.

- `POST /v1/jobs`: submit `{ "protocolVersion": 1, "plan": <canonical model plan> }`; returns HTTP 202 with job ID and input SHA-256.
- `GET /v1/jobs/{uuid}`: retrieve queued/running/completed/failed/cancelled/timed_out status, solver pin and, when complete, result plus provenance.
- `DELETE /v1/jobs/{uuid}`: cancel a queued or running job.

The service rejects non-SI plans, unpinned solver versions/source revisions, invalid node/member counts, oversized requests, unauthenticated calls and worker responses that claim independent benchmark verification or design-code checks that have not been performed.

## Container boundary

Set `SHS_PYNITE_SERVICE_TOKEN` to a random server-side secret of at least 32 characters and `SHS_PYNITE_WORKER_IMAGE` to an immutable OCI image reference ending in `@sha256:<digest>`. The image must run the pinned worker as its entrypoint, read one JSON request line from stdin and emit one response line to stdout. The service invokes Docker without a shell and applies:

- `--network none`, `--read-only`, non-root UID/GID 65532;
- `--cap-drop ALL`, `--security-opt no-new-privileges`;
- bounded memory, CPU, process count and a 64 MiB no-exec temporary filesystem;
- one job timeout and bounded request/response bytes.

The container runtime host and Docker daemon are part of the trusted computing base. Do not expose the Docker socket to browsers or tenant workloads. Use a private service network, TLS at the trusted reverse proxy, secret rotation, host patching, image scanning and an allowlisted image registry.

## Current limits — not production complete

- Execution job envelopes, lifecycle state, errors, solver results and provenance are now persisted through the injected PostgreSQL jobStore (server/pynite-execution-job-store.mjs; migration 002_pynite_execution_jobs.sql). The service refuses to start without this durable adapter; it has no process-memory fallback. The in-memory dispatcher remains single-process. On service restart, abandoned queued/running records are marked failed with WORKER_RESTARTED and must be resubmitted; automatic queue recovery/retry and multi-worker claiming are not implemented. Deploy exactly one worker-service instance until a lease/claim protocol is added. Add encrypted result/object storage, retention/deletion and backup policy before production.
- The service token is a service credential, not end-user authentication or tenant authorization. Add a trusted gateway that validates user identity, project access, quotas and audit identity.
- The frontend is not connected. Add a backend-owned client that submits only canonical plans and validates results with `parsePyNiteWorkerResponse` before exposing them to UI state.
- Add idempotency keys, per-tenant rate limits, queue backpressure metrics, structured audit logs, tracing, health/readiness endpoints and operational alerts.
- The immutable worker OCI image has not yet been built or attested. Pin the base image by digest, build from the immutable PyNite source revision, generate an SBOM, scan it and record the final image digest.
- Container cancellation/timeout behavior must be exercised against the actual supported Docker/containerd runtime. The default local executor uses Docker CLI and requires the daemon to be available.
- A production deployment needs infrastructure review, threat modelling, penetration testing and recovery/retention tests.

## Verification

Run the service unit tests with:

```bash
node --test server/pynite-job-service.test.mjs
```

This command is documented but has not been executed in the current quota period. The service does not make PyNite numerical output verified, safe for design, or code compliant. Keep the PR draft until the test suite, real container lifecycle, numerical benchmark matrix and professional review gates are complete.


## Same-origin application gateway

`server/pynite-application-gateway.mjs` adds the next server boundary between the authenticated web application and the private solver service.

- The host application injects its identity resolver, project-level authorization policy and canonical model-plan builder.
- The browser submits only an explicit load-case/load-combination selection and project route; a client-supplied plan is ignored.
- The gateway loads/builds the plan from trusted project state, then forwards it with the server-held service credential.
- Job receipts are associated with the authenticated subject and project through the required `jobStore` adapter. Read/cancel operations require ownership plus fresh project permission; inaccessible jobs return 404.
- Added tests for unauthenticated requests, project authorization, trusted plan construction, server-only credentials and cross-user job access.

This is an adapter seam, not yet wired to a real identity provider, project persistence layer, or frontend route. `server/pynite-job-store.mjs` provides a PostgreSQL adapter and `server/migrations/001_pynite_analysis_jobs.sql` defines the durable ownership table. The host must run the migration and inject a shared PostgreSQL pool-backed store. The service token remains server-only.


### Stale model result suppression

When the application gateway receives a status poll, it rebuilds the current canonical plan from the authorized project and hashes the exact JSON envelope. If the current hash differs from the submitted `inputSha256`, it marks the job stale, cancels queued/running work, and never returns the old result. If project model reconstruction fails, the gateway fails closed and suppresses the result. This is a poll-time guard; the frontend poller is not wired yet, and the PostgreSQL job store persists ownership and invalidation across application restarts and instances.


### Durable application job ownership

The gateway refuses to start without a job-store adapter; there is no process-local ownership fallback. `createPostgresPyniteJobStore({ pool })` uses parameterized PostgreSQL queries for job creation, ownership lookup and stale-state persistence. Apply `server/migrations/001_pynite_analysis_jobs.sql` before deployment and inject a shared, appropriately permissioned pool. Database availability failures fail closed rather than exposing solver results. The application must still configure backups, encryption at rest, retention/deletion policy, tenant quotas and operational monitoring.


### Durable execution records increment (2026-11-20)

- Added server/pynite-execution-job-store.mjs and migration 002_pynite_execution_jobs.sql to persist the canonical input envelope, SHA-256, queued/running/terminal status, timestamps, structured errors, solver result and provenance in PostgreSQL JSONB.
- The worker service refuses to start without an injected durable store, writes the record before acknowledging HTTP 202, persists lifecycle transitions/results, reads status from durable storage and reports database failures without pretending the operation succeeded.
- On startup, abandoned queued/running jobs are closed as WORKER_RESTARTED failures and must be resubmitted; the service does not silently replay potentially stale analyses.
- Added service-level persistence/restart tests and PostgreSQL adapter query-contract tests; workflow path filters and test command include the new files.
- Explicit limits: the dispatch queue remains in-process and is not a durable multi-worker queue. Run exactly one worker-service instance; multi-instance claiming/leases, safe retries/idempotency, DB integration tests against a real PostgreSQL server, retention/deletion, encryption/backups, monitoring and deployment wiring remain open. The host must inject a PostgreSQL-backed store; no database credentials or client are embedded.
- These tests are authored but not executed because Actions quota is still deferred. No live database or worker deployment is claimed.

## Host runtime wiring

The worker module intentionally does not create a PostgreSQL connection or start itself from environment variables. The deployment host owns the database client, secret configuration and lifecycle, then injects the adapter:

```js
import { Pool } from "pg";
import { createPyniteJobService } from "../server/pynite-job-service.mjs";
import { createPostgresPyniteExecutionJobStore } from "../server/pynite-execution-job-store.mjs";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const jobStore = createPostgresPyniteExecutionJobStore({ pool });
const server = createPyniteJobService({
  token: process.env.SHS_PYNITE_SERVICE_TOKEN,
  image: process.env.SHS_PYNITE_WORKER_IMAGE,
  jobStore,
});
server.listen(Number(process.env.PORT || 8080), "127.0.0.1");
```

Install and pin the `pg` package in the host deployment (it is deliberately not added to the browser application dependencies). Use verified TLS/database credentials supplied by the deployment secret manager, apply migrations 001 and 002 before starting the gateway/worker, and restrict the database role to the required tables. The snippet is an integration contract, not evidence that this repository has a configured PostgreSQL deployment. Do not scale this worker service beyond one instance until durable claim/lease coordination is implemented.
