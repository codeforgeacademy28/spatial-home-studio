# CI toolchain and npm peer-resolution incident

**Status:** npm CLI pin and dependency installation confirmed; CI has progressed to strict TypeScript checking. The syntax error and 13 additional type errors have been corrected on follow-up PR #291; fresh verification is pending.  
**Last updated:** 2026-12-01

## Observed failure

On 2026-12-01, the latest observed application CI run for PR #288 was [46572686816](https://github.com/codeforgeacademy28/spatial-home-studio/actions/runs/46572686816). Runner setup, checkout and Node setup succeeded. The environment reported Node.js `v22.23.5` and npm `10.9.9`. The `Install dependencies` step failed with:

```text
npm error Cannot read properties of null (reading 'edgesOut')
```

The dependency audit, typecheck, unit tests and production build were skipped. This is an observed package-manager installation failure, not a code-level test result.

The same npm 10.9.9 / Node 22 setup is present in the application CI and the PyNite worker workflow. The worker's Python benchmark step therefore cannot be reached until application dependency installation succeeds.

## Upstream evidence and selected toolchain

The npm CLI maintainers track this Arborist peer-resolution failure in [npm/cli issue #9787](https://github.com/npm/cli/issues/9787). The issue documents the `edgesOut` crash in npm 10 and states that the fix is present in npm 11; the 10.x line is not receiving the Arborist change.

The CI now pins:

| Tool | Exact version | Reason |
|---|---:|---|
| Node.js | `22.23.5` | Exact patch observed in the failing runner; compatible with the selected npm release |
| npm CLI | `11.21.3` | Released 2026-11-17; bundles `@npmcli/arborist@9.9.4`, which contains the peer-resolution fix |

Primary source checks:

- [npm CLI v11.21.3 release](https://github.com/npm/cli/releases/tag/v11.21.3), published 2026-11-17; release dependency list records Arborist 9.9.4.
- [npm CLI v11.21.3 package manifest](https://github.com/npm/cli/blob/v11.21.3/package.json), which declares Node engine `^20.17.0 || >=22.9.0`. Node 22.23.5 satisfies this requirement.
- [npm CLI issue #9787](https://github.com/npm/cli/issues/9787), which records the npm 10 failure and maintainer confirmation that the fix is in npm 11.

The workflows install the exact npm CLI version and assert `npm --version` before running `npm install`, audit, typecheck, tests or build. The pin is applied to both application CI and the Node-based portions of the PyNite worker/database workflow.

## Verification status

- The failing PR #288 log was inspected and the failure was reproduced as a recorded CI event; no local reproduction is claimed.
- The workflow change is committed on a branch stacked on structural PR #287.
- The remediation itself is **not yet verified** until GitHub Actions executes the new pinned-install step and reaches subsequent jobs.
- No typecheck, Vitest, production build, PyNite unittest, OpenSeesPy parity or PostgreSQL integration pass is claimed by this documentation.

## Remaining reproducibility work

This change pins the Node/npm toolchain only. It does **not** lock the application dependency graph:

- `package.json` still contains version ranges.
- No npm lockfile is committed on the inspected structural branch.
- CI still uses `npm install`, not `npm ci`.

Next, generate and review a committed `package-lock.json` using the pinned npm CLI, verify its integrity and platform assumptions, then change CI to `npm ci`. Keep the PyNite source SHA and exact Python runtime pins independently verified. Do not claim reproducible dependency resolution until the lockfile-based workflow passes.

This CI remediation does not alter solver mathematics, model semantics, engineering acceptance or the human review gate. Structural results remain experimental and require qualified structural-engineer review.
