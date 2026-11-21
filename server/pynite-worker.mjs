import { Pool } from "pg";
import { createPostgresPyniteWorkerQueue } from "./pynite-worker-queue.mjs";
import { createPyniteWorkerRunner } from "./pynite-worker-runner.mjs";
import { createPyniteDockerExecutor } from "./pynite-job-service.mjs";

const databaseUrl = process.env.DATABASE_URL;
const image = process.env.PYNITE_WORKER_IMAGE;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
if (!image || !/@sha256:[a-f0-9]{64}$/i.test(image)) throw new Error("PYNITE_WORKER_IMAGE must be an immutable digest-pinned image reference");
const integer = (name, fallback, min, max) => {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(`${name} must be an integer from ${min} to ${max}`);
  return value;
};
const concurrency = integer("PYNITE_WORKER_CONCURRENCY", 1, 1, 8);
const leaseMs = integer("PYNITE_WORKER_LEASE_MS", 30_000, 5_000, 300_000);
const heartbeatMs = integer("PYNITE_WORKER_HEARTBEAT_MS", 10_000, 1_000, Math.floor((leaseMs - 1) / 2));
const timeoutMs = integer("PYNITE_WORKER_TIMEOUT_MS", 60_000, 1_000, 600_000);
const pollMs = integer("PYNITE_WORKER_POLL_MS", 500, 50, 30_000);
const pool = new Pool({ connectionString: databaseUrl, max: concurrency + 3, connectionTimeoutMillis: 10_000, application_name: "spatial-home-studio-pynite-worker" });
const queue = createPostgresPyniteWorkerQueue({ pool });
const execute = createPyniteDockerExecutor(image, {
  responseBytes: integer("PYNITE_RESPONSE_BYTES", 8 * 1024 * 1024, 1024, 64 * 1024 * 1024),
  memory: process.env.PYNITE_SOLVER_MEMORY ?? "1g",
  cpus: process.env.PYNITE_SOLVER_CPUS ?? "1",
  pids: process.env.PYNITE_SOLVER_PIDS ?? "128",
});
const runner = createPyniteWorkerRunner({ queue, execute, concurrency, leaseMs, heartbeatMs, timeoutMs, pollMs, onError: error => process.stderr.write(`[pynite-worker] ${error?.stack ?? error}\n`) });
let stopping = false;
async function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  process.stderr.write(`[pynite-worker] received ${signal}; draining active jobs\n`);
  try { await runner.stop({ abortActive: true }); }
  finally { await pool.end(); process.exit(0); }
}
process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
await runner.start();
process.stderr.write(`[pynite-worker] started id=${runner.workerId} concurrency=${concurrency}\n`);
