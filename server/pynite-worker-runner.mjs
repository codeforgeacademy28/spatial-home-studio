import { randomUUID } from "node:crypto";

/**
 * Independent PostgreSQL-backed worker process. Run one runner per process;
 * PostgreSQL SKIP LOCKED claims coordinate any number of replicas.
 */
export function createPyniteWorkerRunner({
  queue, execute, workerId = randomUUID(), concurrency = 1,
  leaseMs = 30_000, heartbeatMs = 10_000, pollMs = 500,
  timeoutMs = 60_000, onError = () => {},
} = {}) {
  if (!queue || typeof queue.claimNext !== "function" || typeof queue.renewLease !== "function" || typeof queue.finish !== "function" || typeof queue.failExpiredLeases !== "function") throw new Error("A PostgreSQL lease queue is required");
  if (typeof execute !== "function") throw new Error("An isolated solver executor is required");
  if (!Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 32) throw new Error("concurrency must be between 1 and 32");
  if (!Number.isSafeInteger(heartbeatMs) || heartbeatMs < 1000 || heartbeatMs >= leaseMs / 2) throw new Error("heartbeatMs must be at least 1s and less than half the lease");
  if (!Number.isSafeInteger(pollMs) || pollMs < 50 || pollMs > 30_000) throw new Error("pollMs must be between 50ms and 30s");

  let stopped = true;
  let loopPromise;
  const active = new Set();
  const controllers = new Map();
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  async function runClaim(claim) {
    const controller = new AbortController();
    controllers.set(claim.id, controller);
    let heartbeat;
    let leaseLost = false;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeoutMs);
    heartbeat = setInterval(async () => {
      try {
        if (!await queue.renewLease(claim.id, claim.claimToken, leaseMs)) {
          leaseLost = true;
          controller.abort();
        }
      } catch (error) {
        onError(error);
        leaseLost = true;
        controller.abort();
      }
    }, heartbeatMs);
    heartbeat.unref?.();
    try {
      const response = await execute(claim.envelope, { signal: controller.signal, workerId, attempt: claim.attempt });
      if (leaseLost) return;
      if (timedOut) {
        await queue.finish(claim.id, claim.claimToken, { status: "timed_out", error: { code: "SOLVER_TIMEOUT", message: "Solver execution exceeded its deadline" } });
        return;
      }
      if (controller.signal.aborted) {
        await queue.finish(claim.id, claim.claimToken, { status: "cancelled" });
        return;
      }
      if (!response || response.protocolVersion !== 1 || !response.result || response.result.status !== "completed" ||
          response.result.solver?.id !== "PyNiteFEA" || response.result.solver?.version !== "3.2.1" ||
          response.result.solver?.sourceRevision !== "88787712a4b0ff2269d266dbef75612e7f8802a9" ||
          response.result.verification?.independentBenchmarkVerified !== false ||
          response.result.verification?.designCodeCheckPerformed !== false) {
        throw Object.assign(new Error("Worker response failed solver provenance and non-certification checks"), { code: "INVALID_SOLVER_RESPONSE" });
      }
      const result = {
        ...response.result,
        provenance: {
          solver: response.result.solver,
          inputSha256: claim.inputSha256,
          submittedAt: claim.createdAt,
          completedAt: new Date().toISOString(),
          workerId,
          attempt: claim.attempt,
        },
      };
      await queue.finish(claim.id, claim.claimToken, { status: "completed", result });
    } catch (error) {
      if (leaseLost) return;
      const status = timedOut ? "timed_out" : controller.signal.aborted ? "cancelled" : "failed";
      const detail = { code: timedOut ? "SOLVER_TIMEOUT" : error?.code || "SOLVER_EXECUTION_FAILED",
        message: String(error?.message || "Solver execution failed").slice(0, 1000) };
      try { await queue.finish(claim.id, claim.claimToken, status === "cancelled" ? { status } : { status, error: detail }); }
      catch (persistError) { onError(persistError); }
    } finally {
      clearTimeout(timer);
      clearInterval(heartbeat);
      controllers.delete(claim.id);
    }
  }

  async function loop() {
    while (!stopped) {
      try {
        await queue.failExpiredLeases();
        while (!stopped && active.size < concurrency) {
          const claim = await queue.claimNext(workerId, leaseMs);
          if (!claim) break;
          const task = runClaim(claim).catch(onError).finally(() => active.delete(task));
          active.add(task);
        }
      } catch (error) { onError(error); }
      if (!stopped && active.size >= concurrency) await Promise.race([...active, sleep(pollMs)]);
      else if (!stopped) await sleep(pollMs);
    }
    await Promise.allSettled([...active]);
  }

  return Object.freeze({
    workerId,
    async start() {
      if (!stopped) return;
      stopped = false;
      loopPromise = loop();
    },
    async stop({ abortActive = true } = {}) {
      if (stopped) return;
      stopped = true;
      if (abortActive) for (const controller of controllers.values()) controller.abort();
      await loopPromise;
    },
    get activeCount() { return active.size; },
  });
}
