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

The application gateway intentionally accepts injected `resolvePrincipal`, `authorizeProject` and `buildAuthorizedPlan` adapters. This repository does not identify the production identity provider, session mechanism, tenant schema or project persistence service. The deployment must implement those adapters using the existing server-side identity/session validation and project ACL system. Do not trust browser-supplied project models or bearer tokens. The browser client in `src/domain/structural-analysis-client.ts` sends only a project ID and explicit load-case/combination selection to same-origin routes; the server must rebuild the solver plan from authorized persisted project data. The `RemoteStructuralAnalysisPanel` is now mounted in the editor behind `VITE_PYNITE_REMOTE_ENABLED=true`; the remote route still fails closed until production adapters and a same-origin reverse-proxy route are configured.

## Frontend integration

Use `createStructuralAnalysisClient` for submit/get/cancel. Poll the same-origin job endpoint with bounded exponential backoff while status is queued/running; stop on completed/failed/cancelled/timed_out/stale, on unmount, or after a finite deadline. Display solver provenance, input hash, warnings and the explicit non-certification notice. Do not display analysis output as a construction approval. The API client and polling/cancellation UI are implemented and mounted behind the explicit Vite feature flag. They are not yet production-operational because the host app has not configured the same-origin route, identity adapter or persisted project authorization.

## Image supply chain and deployment

The manual image workflow builds the image, emits BuildKit SBOM/provenance, scans the published digest for HIGH/CRITICAL vulnerabilities, and creates a GitHub build-provenance attestation. Publish only from a trusted repository workflow identity. Verify the attestation and scan output before deployment. The image build is a definition, not evidence of a successful build or deployed service. Runtime deployment, registry access, secrets, network policies, backups and alerting are owned by the target environment.

## Retention and privacy

`pruneTerminal({ olderThanDays, limit })` deletes terminal execution rows and matching ownership/audit rows using bounded batches and `SKIP LOCKED`. It defaults to 30 days when invoked without options. Do not delete queued/running jobs. Align retention with contractual, audit and privacy requirements before enabling scheduled pruning. The pruning operation removes matching ownership rows in the same SQL statement; preserve any separately exported audit records according to the organization's retention policy.


## Repository migration runner and integration test

The repository includes `server/pynite-migrations.mjs` and `server/migrate.mjs`. The runner acquires a PostgreSQL advisory lock, applies numbered SQL migrations in lexical order, commits each migration transactionally, records SHA-256 checksums, and refuses modified content for an already-applied migration.

Run it only against an explicitly approved target after a restorable backup:

```sh
npm install
DATABASE_URL="$APPROVED_STAGING_DATABASE_URL" node server/migrate.mjs
```

The CLI requires `DATABASE_URL`, uses a single connection, and does not guess a target. Review the exact environment and database identity before execution. Do not run it against production as part of an unreviewed CI job.

The opt-in integration suite is `server/pynite-postgres.integration.test.mjs`. It uses a dedicated disposable database supplied through `PYNITE_TEST_DATABASE_URL`; it applies the migrations and tests simultaneous claims from independent queue adapters, stale fencing tokens, cancellation of running and queued jobs, expired-lease recovery and terminal retention. The Actions job runs only when the repository secret `PYNITE_TEST_DATABASE_URL` is configured. Use a dedicated disposable database with permission to create tables; never use a production database. Until this job has executed successfully, live PostgreSQL verification remains open.


## Runtime entrypoints added

- `server/pynite-api.mjs`: starts the durable solver HTTP service using PostgreSQL execution storage and external-worker mode. Requires `DATABASE_URL`, `PYNITE_SERVICE_TOKEN` (32+ characters), and `PYNITE_WORKER_IMAGE` pinned by sha256 digest.
- `server/pynite-worker.mjs`: starts the PostgreSQL lease runner, claims jobs across replicas, renews leases and executes the immutable worker image through the hardened Docker executor. Requires the same database and image digest; tune concurrency, heartbeat, lease and resource limits through documented environment variables.
- `server/pynite-gateway.mjs`: starts the same-origin application gateway. It refuses to start unless three server-side adapter modules are supplied: `PYNITE_IDENTITY_ADAPTER_MODULE` exporting `resolvePrincipal`, `PYNITE_PROJECT_ADAPTER_MODULE` exporting `authorizeProject`, and `PYNITE_MODEL_PLAN_ADAPTER_MODULE` exporting `buildAuthorizedPlan`. Adapter modules must be server-only and must load the user's real session and project ACL from the host platform.
- The worker uses a local Docker daemon to launch a network-disabled solver container. Run it only on a dedicated worker host; do not mount the Docker socket into an untrusted shared application pod. The Docker socket is effectively host-root access. For Kubernetes, replace the injected executor with a per-job sandbox/Job API implementation and narrowly scoped service account before deployment.
- The solver Dockerfile now requires `PYTHON_BASE_IMAGE` to be an immutable digest-pinned Python 3.11 slim Bookworm image. It generates a transitive hash lock with pinned pip-tools during the build and installs runtime dependencies using `pip --require-hashes`. Supply the required `python_base_image` workflow-dispatch input as an immutable digest-pinned Python 3.11 slim Bookworm reference.
- The image workflow publishes both a version tag and a commit-SHA tag, emits SBOM/provenance, scans the pushed digest, and attests the digest. The workflow has not been run in this session.


## Frontend feature flag

The remote job panel is mounted in the editor but disabled by default. Set `VITE_PYNITE_REMOTE_ENABLED=true` in the frontend build environment only after the same-origin gateway route, server-side session adapter, project ACL adapter and trusted persisted-model plan builder are deployed. The UI polls with exponential backoff and a finite deadline; it does not expose service credentials.


## Dedicated Linux host deployment units

Systemd unit templates are provided under `deploy/systemd/` for the API, worker and gateway. They are not enabled automatically and require a dedicated host plus an operator-managed reverse proxy.

1. Install the repository at `/opt/spatial-home-studio`, install Node.js 22, PostgreSQL client dependencies and Docker Engine on the dedicated worker host. From the repository root run `npm install --omit=dev`.
2. Configure and verify the immutable image workflow first. Pull the exact image digest on the worker host: `docker pull "$PYNITE_WORKER_IMAGE"`. Do not use a mutable tag in environment files.
3. Create a restricted OS service account `shs-pynite` for API/gateway and a separate `shs-pynite-worker` account for the worker. The worker account must access the Docker socket to launch isolated solver containers. **Membership in the Docker group is effectively root on that host.** Keep this machine dedicated, restrict SSH/admin access, and do not run untrusted workloads or store unrelated production secrets there.
4. Create root-owned mode-0600 environment files:
   - `/etc/spatial-home-studio/pynite-api.env`: `DATABASE_URL`, `PYNITE_SERVICE_TOKEN`, `PYNITE_WORKER_IMAGE`, `PORT=8081`.
   - `/etc/spatial-home-studio/pynite-worker.env`: `DATABASE_URL`, `PYNITE_WORKER_IMAGE`, optional `PYNITE_WORKER_CONCURRENCY`, `PYNITE_WORKER_LEASE_MS`, `PYNITE_WORKER_HEARTBEAT_MS`, `PYNITE_WORKER_TIMEOUT_MS`, `PYNITE_WORKER_POLL_MS`, and solver memory/CPU/PID limits.
   - `/etc/spatial-home-studio/pynite-gateway.env`: `DATABASE_URL`, `PYNITE_SERVICE_TOKEN`, `PYNITE_SERVICE_URL=https://<private-api-host>`, `PYNITE_IDENTITY_ADAPTER_MODULE=file:///etc/spatial-home-studio/adapters/identity.mjs`, `PYNITE_PROJECT_ADAPTER_MODULE=file:///etc/spatial-home-studio/adapters/projects.mjs`, `PYNITE_MODEL_PLAN_ADAPTER_MODULE=file:///etc/spatial-home-studio/adapters/model-plan.mjs`, and `PORT=8080`.
5. Implement the three adapter modules using the actual host session, project ACL and persisted project model. The gateway refuses to start if exports are absent. The model-plan adapter must reconstruct the canonical model from trusted server state, never from browser-supplied geometry.
6. Place a TLS reverse proxy in front of the API/gateway. The gateway requires HTTPS for non-loopback solver API URLs. Expose only the same-origin application routes publicly; keep the solver API private and restrict it to the gateway network identity.
7. Install the three systemd units, reload systemd, then start API, worker and gateway. Configure database backups, migration review, TLS renewal, queue/lease monitoring, rate limits, log retention and incident alerts before production traffic.
8. Enable `VITE_PYNITE_REMOTE_ENABLED=true` only in the frontend build after the same-origin proxy and real adapters have been acceptance-tested.

The worker's Docker socket requirement is a deliberate trust boundary, not a Kubernetes deployment recipe. Do not mount `/var/run/docker.sock` into a shared app pod. A cluster deployment must implement a separate per-job sandbox executor and RBAC-scoped workload API first. No systemd service has been installed or started by this repository change.
