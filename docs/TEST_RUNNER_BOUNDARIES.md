# Test runner boundaries

## Application tests

The root `npm test` command runs Vitest. Its configuration is intentionally
scoped to `src/**/*.test.ts` and `src/**/*.test.tsx`. Vitest must not collect
the backend's `server/**/*.test.mjs` files: those use Node's built-in
`node:test` API and do not register Vitest suites.

## Backend tests

Backend tests remain owned by Node's built-in test runner and are invoked
explicitly with `node --test` in the PyNite worker workflow. This keeps
framework globals, lifecycle hooks and assertion semantics isolated.

## Verification and limitations

This configuration change addresses the observed "No test suite found in
file" collection failures for server-side Node tests. It does not fix or mask
application test failures. In particular, the previously observed DXF export,
storey-duplication undo, project-storage validation precedence and
structural-analysis gateway/cancellation failures remain separate defects and
must continue to fail until corrected.

The configuration is not a solver verification and does not change structural
analysis behavior. Human engineering review remains mandatory.
