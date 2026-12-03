# PyNite reference worker

This directory contains an isolated JSON-lines adapter for the exact PyNiteFEA 3.2.1 source revision recorded in the model-plan serializer.

## Runtime

- Python: 3.11
- PyNite source: `JWock82/Pynite@88787712a4b0ff2269d266dbef75612e7f8802a9`
- Runtime package versions in CI: NumPy 2.4.6, SciPy 1.17.1, Matplotlib 3.11.1, PrettyTable 3.18.0
- Source licence: MIT (see the pinned upstream LICENSE file)

The CI workflow checks out that immutable source revision into `pynite-source/` and adds it to `PYTHONPATH`; the worker imports the source tree directly. It does not install or trust a floating PyPI release.

## Protocol

Send one JSON object per input line:

```json
{"protocolVersion":1,"plan":{ "...": "complete PyNiteFEA321ModelPlan" }}
```

The worker emits exactly one JSON response per line. A successful response has `result.status = "completed"`; a failure has a structured `error.code` and `error.message`. Solver exceptions never produce partial result payloads.

The TypeScript side should use `createPyNiteWorkerRequest` and `parsePyNiteWorkerResponse` from `src/domain/pynite-worker-protocol.ts`. Do not accept raw worker JSON directly in application state.

## Run tests locally

From the repository root, with the pinned PyNite source checkout at `./pynite-source` and the CI dependency versions installed:

```bash
PYTHONPATH="$PWD/pynite-source" python -m unittest discover -s workers/pynite -p "test_*.py" -v
```

The suite includes fake-engine boundary tests and real PyNite axial-bar, cantilever, simply-supported uniform-load and midspan point-load, member-load, portal-frame, multi-storey-frame, release and mesh-refinement benchmarks. The branch-push workflow at .github/workflows/pynite-benchmarks.yml is configured to run the pinned PyNite worker suite independently of the Node/TypeScript application checks; it still needs to be made available from the repository default branch or explicitly dispatched before a run can be observed. The separate OpenSeesPy portal-frame comparison remains a distinct workflow.

## Scope and safety

- First-order linear frame analysis only; stability and statics checks are always enabled.
- SI units only. The serializer passes PyNite `rho` as weight density N/m³, not canonical mass density kg/m³.
- Explicit support restraint masks and member end releases are passed through without inferring restraints from semantic labels.
- Output includes nodal displacements/reactions and local/global member end actions.
- No implicit self-weight, nonlinear/P-Delta analysis, plates/shells, foundations, member capacity checks, serviceability checks or building-code checks.
- This worker is not a web service and is not launched by the browser. A production deployment needs a separately secured backend/job runner with resource limits, authentication, audit logging and controlled artifact retention.
- Numerical results are not approved for construction until the independent benchmark programme and qualified engineering review are complete.


## Additional input hardening

The worker rejects duplicate support records for a node because PyNite's `def_support` replaces the complete six-DOF mask rather than merging masks. It cross-checks the twelve rotational release flags against end-connection provenance and rejects translational releases (not supported by this adapter). JSON-lines parsing rejects duplicate object keys and non-standard `NaN`/infinity constants. These checks prevent ambiguous or silently overwritten model semantics before solver construction.

The worker also recomputes the expected PyNite member rotation from endpoint coordinates and the authored local-axis roll, mirroring the pinned `Member3D.T()` basis branch. A mismatched `rotationDegrees` is rejected before the engine receives the member. This prevents a valid-looking but stale or tampered orientation value from silently changing the member stiffness axes.

The real-engine test suite also contains a rolled cantilever parity check: rotating the authored section roll by 90° on a horizontal member must swap the bending inertia used by a global-Y tip load, matching the section's orthogonal inertia ratio. This test is authored but remains unexecuted until CI can start a runner.

Additional real-engine analytical cases now cover a member point load at an interior location (cantilever tip deflection and root reactions) and cantilever torsion (tip twist and root torque), alongside the previous point-at-node, axial, uniform-distributed and rolled-inertia cases. All remain authored tests pending execution on the pinned runtime.## Additional real-engine coverage

A real-engine inclined-member axial benchmark now exercises a 3-4-5 member with a global load resolved along its axis. It checks both global displacement components and the support reaction vector against the closed-form axial-bar solution. Like the other real-engine cases, it is authored but not verified until the pinned CI runner executes it.


## Authenticated backend job-service scaffold

A standalone Node.js HTTP service now exists at `server/pynite-job-service.mjs`. It accepts the typed JSON-lines envelope over an authenticated server-to-server API, queues bounded jobs, enforces a timeout, supports status/cancellation, and records the immutable input SHA-256 plus solver/source provenance alongside each completed result.

The default executor launches one container per job with no network, read-only root filesystem, non-root UID, dropped Linux capabilities, no-new-privileges, and Docker memory/CPU/PID limits. The service refuses a worker image reference without an immutable `@sha256:` digest. The API token must remain server-side; never put it in browser code or a Vite `VITE_*` variable.

This is an integration scaffold, not a production deployment: job state is in-memory and is lost on restart; there is no durable database/object-store retention, tenant identity/authorization model, rate limiter, frontend client, deployment manifest, container image build/reproducibility attestation, or operational monitoring yet. Bind behind a private reverse proxy or service mesh and complete those controls before exposing it to users. Do not mount a host Docker socket into an untrusted application container or expose this service directly to the public internet.

The service tests are in `server/pynite-job-service.test.mjs` and use Node's built-in test runner. They have been authored but not executed in this quota period.


## Authenticated application gateway

The host application can expose `server/pynite-application-gateway.mjs` as its same-origin API adapter. It deliberately requires injected authentication, project authorization and trusted project-plan construction callbacks. The browser sends only a load-case/load-combination selection; the gateway does not trust a plan supplied by the client and keeps the PyNite service bearer token server-side.

The gateway now requires a durable job-store adapter; `server/pynite-job-store.mjs` provides PostgreSQL ownership/invalidation persistence and `server/migrations/001_pynite_analysis_jobs.sql` defines its schema. Apply the migration and inject a shared PostgreSQL pool in deployment. The real identity provider/project-store callbacks and handler registration are not wired, and no frontend integration is present. The worker service's queue and result payloads remain process-memory only and still need durable persistence.


## Current deployment and verification status (2026-11-21)

The older scaffold notes above describe the initial implementation and are superseded by the current runtime files:

- `server/pynite-api.mjs` starts the PostgreSQL-backed solver API in external-worker mode.
- `server/pynite-worker.mjs` runs a separate lease-polling worker process and executes the solver image by immutable digest.
- `server/pynite-gateway.mjs` starts the application gateway only when real server-side identity, project-authorization and trusted model-plan modules are configured.
- `server/pynite-migrations.mjs` and `server/migrate.mjs` provide ordered, checksum-protected database migration application.
- `src/editor/RemoteStructuralAnalysisPanel.tsx` is mounted in the editor behind `VITE_PYNITE_REMOTE_ENABLED=true`. It submits, polls and cancels through the same-origin API; remote project authorization remains server-side.
- The worker image workflow requires the `python_base_image` dispatch input to contain an immutable Python 3.11 slim Bookworm image digest. The build generates a transitive hash lock and installs using `--require-hashes`.

The worker launches solver containers through a local Docker daemon. Use a dedicated worker host; Docker socket access is effectively host-root. A Kubernetes deployment must replace the executor with a per-job sandbox/Job API and a narrowly scoped service account. Do not mount the host Docker socket into a shared application pod.

The editor now has a first deterministic authoring foundation for simple roofs, ceilings, finish takeoff and MEP component registers/routes. These are geometry and inventory features only, not MEP engineering design or statutory compliance. The preliminary BOQ leaves unsourced rates blank and does not include all construction trades.

A 3D OpenSeesPy parity fixture now compares a spatial cantilever under biaxial bending and torsion, including all six tip displacement/rotation components and support reaction components. The fixture is authored, not executed. No live PostgreSQL migration, benchmark execution, image publication/attestation, deployment or qualified engineer review is claimed as complete.

## Independent result equilibrium audit

After the TypeScript protocol parser validates the worker's source pin, result ordering, IDs and finite vectors, it recomputes global force/moment balance from the submitted canonical loads and returned support reactions. It also checks each member's free-body balance from its global end actions and the original point/distributed member loads. Combination factors are applied once in this audit, matching the PyNite combination used for execution. Global moments use the first submitted node as a deterministic local reference point; the reference is returned with the diagnostic so large survey-coordinate offsets do not unnecessarily amplify rounding.

The audit rejects empty frame plans rather than allowing a vacuous pass. It uses 1e-4 N / 1e-4 N·m absolute floors plus a 1e-8 relative scale. These are numerical consistency tolerances only. Residuals and false pass flags remain visible; this does not mark a model safe, certify the solver, replace closed-form/second-engine benchmarks, or perform member design/code checks. The new fixtures are authored but unexecuted while the repository Actions quota/runner issue remains deferred.

## CI package-manager toolchain

The application and PyNite workflow jobs that invoke npm pin Node.js to `22.23.5` and upgrade the bundled npm CLI to `11.21.3` before dependency installation. This avoids the observed npm 10.9.9 Arborist peer-resolution crash (`Cannot read properties of null (reading 'edgesOut')`) before the worker's Python tests can start. The pinned npm CLI declares Node compatibility `^20.17.0 || >=22.9.0`; Node 22.23.5 satisfies that range.

This is a CI toolchain pin, not a complete application dependency lock. The repository still needs a committed npm lockfile and a switch from `npm install` to `npm ci` before the full JavaScript dependency graph is reproducible. The PyNite source revision and Python runtime package pins remain separate from this Node/npm toolchain.

## Simply supported midspan point-load benchmark

The real PyNite suite now also executes the two-element simply supported beam from Fixture C in STRUCTURAL_REFERENCE_BENCHMARKS.md. It applies an authored -2,000/1.5 N nodal load at the shared midspan node; the fixture's 1.5 load-combination factor produces the 2,000 N analysis load. The test compares support reactions, midspan deflection, both adjacent member-end moment magnitudes, zero support moments, force equilibrium and moment equilibrium with the independent closed-form solution.

The branch-push workflow is configured to check out the immutable PyNite source SHA, verify the MIT license marker, install the exact NumPy/SciPy/Matplotlib/PrettyTable versions and run test_worker.py without depending on the application's npm installation or TypeScript test suite. This avoids losing the real-engine benchmark result when unrelated frontend tests fail. The first worker workflow run 46668964012 executed 35 tests: 34 passed and the new point-load case failed because the test used magnitudeN instead of the node-load protocol's magnitude field. The field was corrected in commit 3307606c78a7c8e39c4807c4456dc74de3e4e656; the rerun is pending, so the new benchmark is not yet verified.


The worker suite also contains a full-span triangular cantilever benchmark: global-FY intensity varies from zero at the fixed end to -1,500 N/m at the free end after combination scaling. Independent tip displacement, tip rotation, support reaction and root moment references are checked with force and moment equilibrium.
