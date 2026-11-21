# PyNite worker queue leases

Migration: `003_pynite_worker_queue_leases.sql` (requires migration 002).

`server/pynite-worker-queue.mjs` adds PostgreSQL primitives for a distributed worker queue:

- Atomic ordered claims use `FOR UPDATE SKIP LOCKED`; concurrent service instances cannot claim the same queued row.
- Each claim receives a random fencing token and bounded lease. Heartbeat and completion/failure writes require that token and an unexpired lease, preventing an expired worker from overwriting a newer owner.
- Expired leases are terminalized as `WORKER_LEASE_EXPIRED`, not automatically replayed. A worker may have completed external computation immediately before losing its lease; automatic retry could duplicate work or produce ambiguous results.
- Job attempt count, worker identity and lease expiry are persisted.

## Important integration boundary

These queue primitives are implemented and unit-tested at the SQL-contract level, but the current HTTP service dispatcher has **not yet been switched** from its local queue to this lease API. Do not run multiple service instances based on this increment alone. The next integration change must make the service claim from PostgreSQL, renew leases during execution, fence cancellation and result writes, and add an idempotent submission contract. The migration must be applied after 002 in each environment before that integration is enabled.

The current queue intentionally fails expired leases rather than retrying automatically. Retry policy requires explicit idempotency and a clear execution-outcome model. No live PostgreSQL concurrency test or deployment is claimed.
