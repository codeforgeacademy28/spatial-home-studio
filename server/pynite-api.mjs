import { Pool } from "pg";
import { createPostgresPyniteWorkerQueue } from "./pynite-worker-queue.mjs";
import { createPostgresPyniteExecutionJobStore } from "./pynite-execution-job-store.mjs";
import { createPyniteJobService } from "./pynite-job-service.mjs";

const databaseUrl = process.env.DATABASE_URL;
const token = process.env.PYNITE_SERVICE_TOKEN;
const image = process.env.PYNITE_WORKER_IMAGE;
if (!databaseUrl) throw new Error("DATABASE_URL is required");
if (typeof token !== "string" || token.length < 32) throw new Error("PYNITE_SERVICE_TOKEN must contain at least 32 characters");
if (!image || !/@sha256:[a-f0-9]{64}$/i.test(image)) throw new Error("PYNITE_WORKER_IMAGE must be an immutable digest-pinned image reference");
const port = Number(process.env.PORT ?? 8081);
const host = process.env.HOST ?? "0.0.0.0";
if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be a valid TCP port");
const pool = new Pool({ connectionString: databaseUrl, max: 12, connectionTimeoutMillis: 10_000, application_name: "spatial-home-studio-pynite-api" });
const jobStore = createPostgresPyniteExecutionJobStore({ pool });
const workerQueue = createPostgresPyniteWorkerQueue({ pool });
const server = createPyniteJobService({ token, image, jobStore, workerQueue, externalWorkers: true });
server.on("error", async error => { process.stderr.write(`[pynite-api] ${error.stack ?? error}\n`); await pool.end(); process.exitCode = 1; });
server.listen(port, host, () => process.stderr.write(`[pynite-api] listening on ${host}:${port}\n`));
async function shutdown(signal) {
  process.stderr.write(`[pynite-api] received ${signal}; closing listener\n`);
  server.close(async () => { await pool.end(); process.exit(0); });
}
process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
