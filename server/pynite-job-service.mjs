import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SOLVER = Object.freeze({
  id: "PyNiteFEA",
  version: "3.2.1",
  sourceRevision: "88787712a4b0ff2269d266dbef75612e7f8802a9",
  licenseExpression: "MIT",
});
const DEFAULT_LIMITS = Object.freeze({
  requestBytes: 8 * 1024 * 1024,
  responseBytes: 8 * 1024 * 1024,
  maxQueued: 20,
  maxConcurrent: 2,
  timeoutMs: 60_000,
  memory: "1g",
  cpus: "1",
  pids: "128",
});
const TERMINAL = new Set(["completed", "failed", "cancelled", "timed_out"]);

function bearerMatches(header, expected) {
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(header.slice(7));
  const wanted = Buffer.from(expected);
  return supplied.length === wanted.length && timingSafeEqual(supplied, wanted);
}

function send(response, status, value) {
  const body = JSON.stringify(value);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  response.end(body);
}

async function readJson(request, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) {
      const error = new Error("Request body exceeds the configured byte limit");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return { value: JSON.parse(Buffer.concat(chunks).toString("utf8")), bytes: Buffer.concat(chunks) };
  } catch {
    const error = new Error("Request body must be valid JSON");
    error.statusCode = 400;
    throw error;
  }
}

function validateEnvelope(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      value.protocolVersion !== 1 || !value.plan || typeof value.plan !== "object" ||
      Array.isArray(value.plan)) {
    throw Object.assign(new Error("Expected protocolVersion 1 and a model plan"), { statusCode: 400 });
  }
  const plan = value.plan;
  if (plan.solver?.id !== SOLVER.id || plan.solver?.version !== SOLVER.version ||
      plan.solver?.sourceRevision !== SOLVER.sourceRevision ||
      plan.solver?.licenseExpression !== SOLVER.licenseExpression ||
      plan.solver?.execution !== "not-executed" || plan.units !== "SI") {
    throw Object.assign(new Error("Solver pin or SI unit contract does not match this service"), { statusCode: 422 });
  }
  if (!Array.isArray(plan.nodes) || !Array.isArray(plan.members) ||
      plan.nodes.length < 1 || plan.nodes.length > 10_000 ||
      plan.members.length < 1 || plan.members.length > 10_000) {
    throw Object.assign(new Error("Model node/member counts are outside the supported limits"), { statusCode: 422 });
  }
}

export function createPyniteDockerExecutor(image, limits = DEFAULT_LIMITS) {
  if (typeof image !== "string" || !/@sha256:[a-f0-9]{64}$/i.test(image)) throw new Error("Solver image must be pinned by an immutable sha256 digest");
  if (!limits || !Number.isSafeInteger(limits.responseBytes) || limits.responseBytes < 1024) throw new Error("A valid solver response byte limit is required");
  return async (payload, { signal }) => {
    if (signal?.aborted) throw Object.assign(new Error("Solver job cancelled"), { code: "CANCELLED" });
    const directory = await mkdtemp(join(tmpdir(), "shs-pynite-"));
    const cidFile = join(directory, "container.id");
    let child;
    let stdout = "";
    let stderr = "";
    try {
      const args = [
        "run", "--rm", "--network", "none", "--read-only",
        "--memory", limits.memory, "--cpus", String(limits.cpus),
        "--pids-limit", String(limits.pids),
        "--cap-drop", "ALL", "--security-opt", "no-new-privileges",
        "--user", "65532:65532", "--tmpfs", "/tmp:rw,noexec,nosuid,size=64m",
        "--cidfile", cidFile, image,
      ];
      const output = await new Promise((resolve, reject) => {
        child = spawn("docker", args, { stdio: ["pipe", "pipe", "pipe"], shell: false });
        const abort = () => child.kill("SIGTERM");
        signal.addEventListener("abort", abort, { once: true });
        if (signal.aborted) abort();
        child.stdout.setEncoding("utf8");
        child.stderr.setEncoding("utf8");
        child.stdout.on("data", chunk => {
          stdout += chunk;
          if (Buffer.byteLength(stdout) > limits.responseBytes) {
            child.kill("SIGKILL");
            reject(new Error("Solver response exceeded the configured byte limit"));
          }
        });
        child.stderr.on("data", chunk => {
          stderr = (stderr + chunk).slice(-32_768);
        });
        child.on("error", reject);
        child.on("close", code => {
          signal.removeEventListener("abort", abort);
          if (signal.aborted) return reject(Object.assign(new Error("Solver job cancelled"), { code: "CANCELLED" }));
          if (code !== 0) return reject(new Error("Isolated solver container exited with code " + code + (stderr ? ": " + stderr : "")));
          resolve(stdout);
        });
        child.stdin.on("error", () => {});
        child.stdin.end(JSON.stringify(payload) + "\n");
      });
      const lines = output.trim().split(/\r?\n/);
      if (lines.length !== 1) throw new Error("Solver must return exactly one JSON response line");
      return JSON.parse(lines[0]);
    } finally {
      if (signal.aborted && child && child.exitCode === null) child.kill("SIGKILL");
      try {
        const cid = (await readFile(cidFile, "utf8")).trim();
        if (cid) {
          await new Promise(resolve => {
            const cleanup = spawn("docker", ["rm", "-f", cid], { stdio: "ignore", shell: false });
            cleanup.on("error", resolve);
            cleanup.on("close", resolve);
          });
        }
      } catch {}
      await rm(directory, { recursive: true, force: true });
    }
  };
}

export function createPyniteJobService({
  token,
  image,
  execute,
  jobStore,
  workerQueue,
  externalWorkers = false,
  limits: overrides = {},
} = {}) {
  if (typeof token !== "string" || token.length < 32) throw new Error("A server-side bearer token of at least 32 characters is required");
  if (typeof image !== "string" || !/@sha256:[a-f0-9]{64}$/i.test(image)) throw new Error("Solver image must be pinned by an immutable 64-character sha256 digest");
  if (!jobStore || typeof jobStore.create !== "function" || typeof jobStore.update !== "function" || typeof jobStore.get !== "function" || typeof jobStore.recoverInterrupted !== "function") throw new Error("A durable execution jobStore with create, update, get and recoverInterrupted methods is required");
  if (externalWorkers && (!workerQueue || typeof workerQueue.cancel !== "function")) throw new Error("External worker mode requires the PostgreSQL lease queue with cancellation support");
  const limits = { ...DEFAULT_LIMITS, ...overrides };
  const executor = execute ?? createPyniteDockerExecutor(image, limits);
  const jobs = new Map();
  const queue = [];
  const maxRetainedJobs = 500;
  let active = 0;
  const ready = externalWorkers ? Promise.resolve(0) : Promise.resolve().then(() => jobStore.recoverInterrupted());

  const startNext = () => {
    while (active < limits.maxConcurrent && queue.length) {
      const job = queue.shift();
      if (job.status !== "queued") continue;
      active += 1;
      job.status = "running";
      job.startedAt = new Date().toISOString();
      const timer = setTimeout(() => {
        job.status = "timed_out";
        job.error = { code: "SOLVER_TIMEOUT", message: "Solver execution exceeded its configured deadline" };
        job.controller.abort();
      }, limits.timeoutMs);
      (async () => {
        try {
          await jobStore.update(job.id, { status: "running", startedAt: job.startedAt });
          const response = await executor(job.envelope, { signal: job.controller.signal, limits });
          if (job.controller.signal.aborted || job.status === "cancelled" || job.status === "timed_out") return;
          if (!response || response.protocolVersion !== 1 || !response.result ||
              response.result.status !== "completed" ||
              response.result.solver?.id !== SOLVER.id ||
              response.result.solver?.version !== SOLVER.version ||
              response.result.solver?.sourceRevision !== SOLVER.sourceRevision ||
              response.result.verification?.independentBenchmarkVerified !== false ||
              response.result.verification?.designCodeCheckPerformed !== false) {
            throw new Error("Worker response failed solver provenance or non-certification checks");
          }
          job.status = "completed";
          job.result = {
            ...response.result,
            provenance: {
              solver: SOLVER,
              inputSha256: job.inputSha256,
              submittedAt: job.createdAt,
              completedAt: new Date().toISOString(),
            },
          };
        } catch (error) {
          if (job.status === "cancelled" || job.status === "timed_out") return;
          job.status = "failed";
          job.error = { code: error?.code || "SOLVER_EXECUTION_FAILED", message: String(error?.message || "Solver execution failed").slice(0, 1000) };
        } finally {
          clearTimeout(timer);
          job.finishedAt = new Date().toISOString();
          try {
            const patch = { status: job.status, finishedAt: job.finishedAt };
            if (job.result) patch.result = job.result;
            if (job.error && (job.status === "failed" || job.status === "timed_out")) patch.error = job.error;
            await jobStore.update(job.id, patch);
          } catch (error) {
            // Never turn a durable completed record into an unpersisted success.
            job.status = "failed";
            job.result = undefined;
            job.error = { code: "JOB_PERSISTENCE_FAILED", message: String(error?.message || "Could not persist solver job state").slice(0, 1000) };
          }
          active -= 1;
          startNext();
        }
      })();
    }
  };

  const server = createServer(async (request, response) => {
    try { await ready; } catch (error) { send(response, 503, { error: { code: "JOB_STORE_UNAVAILABLE", message: String(error?.message || "Durable job store is unavailable") } }); return; }
    if (!bearerMatches(request.headers.authorization, token)) {
      send(response, 401, { error: { code: "UNAUTHORIZED", message: "Valid service credentials are required" } });
      return;
    }
    const url = new URL(request.url || "/", "http://localhost");
    if (request.method === "POST" && url.pathname === "/v1/jobs") {
      try {
        const { value, bytes } = await readJson(request, limits.requestBytes);
        validateEnvelope(value);
        if (!externalWorkers && queue.length >= limits.maxQueued && active >= limits.maxConcurrent) {
          send(response, 429, { error: { code: "QUEUE_FULL", message: "Solver queue is full" } });
          return;
        }
        while (!externalWorkers && jobs.size >= maxRetainedJobs) {
          const oldestTerminal = [...jobs.values()].find(candidate => TERMINAL.has(candidate.status));
          if (!oldestTerminal) {
            send(response, 429, { error: { code: "RETENTION_CAPACITY", message: "All retained job slots are occupied by active jobs" } });
            return;
          }
          jobs.delete(oldestTerminal.id);
        }
        const now = new Date().toISOString();
        const id = randomUUID();
        const job = {
          id, status: "queued", createdAt: now, envelope: value,
          inputSha256: createHash("sha256").update(bytes).digest("hex"),
          controller: new AbortController(),
        };
        try { await jobStore.create(job); } catch (error) { send(response, 503, { error: { code: "JOB_STORE_UNAVAILABLE", message: "Could not durably record the solver job" } }); return; }
        if (!externalWorkers) {
          jobs.set(id, job);
          queue.push(job);
          startNext();
        }
        send(response, 202, { id, status: job.status, inputSha256: job.inputSha256 });
      } catch (error) {
        send(response, error.statusCode || 422, { error: { code: "INVALID_JOB", message: String(error.message || "Invalid job") } });
      }
      return;
    }
    const match = url.pathname.match(/^\/v1\/jobs\/([0-9a-f-]{36})$/i);
    if (!match) {
      send(response, 404, { error: { code: "NOT_FOUND", message: "Route not found" } });
      return;
    }
    let persisted;
    try { persisted = await jobStore.get(match[1]); } catch (error) { send(response, 503, { error: { code: "JOB_STORE_UNAVAILABLE", message: "Could not read durable solver job state" } }); return; }
    if (!persisted) {
      send(response, 404, { error: { code: "JOB_NOT_FOUND", message: "Job does not exist or has expired" } });
      return;
    }
    if (request.method === "DELETE") {
      const job = jobs.get(match[1]);
      if (externalWorkers) {
        try { await workerQueue.cancel(match[1]); }
        catch { send(response, 503, { error: { code: "JOB_STORE_UNAVAILABLE", message: "Could not persist cancellation" } }); return; }
      } else if (job && (job.status === "queued" || job.status === "running")) {
        job.status = "cancelled";
        job.controller.abort();
        job.finishedAt = new Date().toISOString();
        try { await jobStore.update(job.id, { status: "cancelled", finishedAt: job.finishedAt }); }
        catch { send(response, 503, { error: { code: "JOB_STORE_UNAVAILABLE", message: "Could not persist cancellation" } }); return; }
      }
      send(response, 202, { id: persisted.id, status: job?.status || persisted.status });
      return;
    }
    if (request.method === "GET") {
      const snapshot = {
        id: persisted.id, status: persisted.status, createdAt: persisted.createdAt,
        startedAt: persisted.startedAt, finishedAt: persisted.finishedAt,
        inputSha256: persisted.inputSha256, solver: SOLVER,
        ...(persisted.result ? { result: persisted.result } : {}),
        ...(persisted.error ? { error: persisted.error } : {}),
      };
      send(response, 200, snapshot);
      return;
    }
    send(response, 405, { error: { code: "METHOD_NOT_ALLOWED", message: "Method not allowed" } });
  });

  return server;
}

// Deployment hosts must construct the service with an injected PostgreSQL-backed jobStore.
