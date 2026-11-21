import test from "node:test";
import assert from "node:assert/strict";
import { createPyniteJobService } from "./pynite-job-service.mjs";

function createMemoryJobStore() {
  const records = new Map();
  return {
    records,
    async create(job) { records.set(job.id, { ...job, status: "queued", result: null, error: null }); },
    async update(id, patch) {
      const record = records.get(id);
      if (!record) throw new Error("missing job");
      Object.assign(record, patch);
    },
    async get(id) { const record = records.get(id); if (!record) return null; const { id: jobId, status, createdAt, startedAt, finishedAt, inputSha256, result, error } = record; return { id: jobId, status, createdAt, startedAt, finishedAt, inputSha256, result, error }; },
    async recoverInterrupted() {
      let count = 0;
      for (const record of records.values()) {
        if (record.status === "queued" || record.status === "running") {
          Object.assign(record, {
            status: "failed",
            error: { code: "WORKER_RESTARTED", message: "Resubmit after worker restart" },
            finishedAt: new Date().toISOString(),
          });
          count += 1;
        }
      }
      return count;
    },
  };
}

const TOKEN = "test-token-that-is-long-enough-for-service-authentication";
const IMAGE = "registry.example.invalid/shs-pynite@sha256:" + "a".repeat(64);
const envelope = {
  protocolVersion: 1,
  plan: {
    solver: { id: "PyNiteFEA", version: "3.2.1", sourceRevision: "88787712a4b0ff2269d266dbef75612e7f8802a9", licenseExpression: "MIT", execution: "not-executed" },
    units: "SI",
    nodes: [{ name: "n1" }],
    members: [{ name: "m1" }],
  },
};
const result = {
  protocolVersion: 1,
  result: {
    status: "completed",
    solver: { id: "PyNiteFEA", version: "3.2.1", sourceRevision: "88787712a4b0ff2269d266dbef75612e7f8802a9" },
    verification: { independentBenchmarkVerified: false, designCodeCheckPerformed: false },
  },
};

async function withServer(options, run) {
  const server = createPyniteJobService({ token: TOKEN, image: IMAGE, jobStore: options.jobStore || createMemoryJobStore(), ...options });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try { await run("http://127.0.0.1:" + address.port); }
  finally { await new Promise(resolve => server.close(resolve)); }
}
async function request(base, path, method = "GET", body) {
  return fetch(base + path, {
    method,
    headers: { authorization: "Bearer " + TOKEN, ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

test("rejects unauthenticated callers", async () => {
  await withServer({ execute: async () => result }, async base => {
    const response = await fetch(base + "/v1/jobs");
    assert.equal(response.status, 401);
  });
});

test("queues a pinned SI model and returns immutable input provenance", async () => {
  await withServer({ execute: async () => result }, async base => {
    const created = await request(base, "/v1/jobs", "POST", envelope);
    assert.equal(created.status, 202);
    const job = await created.json();
    assert.match(job.inputSha256, /^[a-f0-9]{64}$/);
    for (let i = 0; i < 20; i += 1) {
      const status = await request(base, "/v1/jobs/" + job.id);
      const snapshot = await status.json();
      if (snapshot.status === "completed") {
        assert.equal(snapshot.result.provenance.inputSha256, job.inputSha256);
        assert.equal(snapshot.result.provenance.solver.sourceRevision, envelope.plan.solver.sourceRevision);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.fail("job did not complete");
  });
});

test("rejects unpinned solver versions before enqueue", async () => {
  await withServer({ execute: async () => result }, async base => {
    const invalid = structuredClone(envelope);
    invalid.plan.solver.version = "latest";
    const response = await request(base, "/v1/jobs", "POST", invalid);
    assert.equal(response.status, 422);
  });
});

test("fails closed if the worker overstates design or benchmark verification", async () => {
  const unsafe = structuredClone(result);
  unsafe.result.verification.designCodeCheckPerformed = true;
  await withServer({ execute: async () => unsafe }, async base => {
    const created = await request(base, "/v1/jobs", "POST", envelope);
    const { id } = await created.json();
    for (let i = 0; i < 20; i += 1) {
      const snapshot = await (await request(base, "/v1/jobs/" + id)).json();
      if (snapshot.status === "failed") {
        assert.equal(snapshot.error.code, "SOLVER_EXECUTION_FAILED");
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.fail("unsafe result was not rejected");
  });
});

test("supports cancellation of a running job", async () => {
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  await withServer({ execute: (_payload, { signal }) => new Promise(resolve => {
    started();
    signal.addEventListener("abort", () => resolve(result), { once: true });
  }) }, async base => {
    const created = await request(base, "/v1/jobs", "POST", envelope);
    const { id } = await created.json();
    await ready;
    const cancelled = await request(base, "/v1/jobs/" + id, "DELETE");
    assert.equal((await cancelled.json()).status, "cancelled");
  });
});


test("rejects oversized request bodies before creating a job", async () => {
  await withServer({
    execute: async () => result,
    limits: { requestBytes: 32 },
  }, async base => {
    const response = await request(base, "/v1/jobs", "POST", envelope);
    assert.equal(response.status, 413);
  });
});

test("rejects malformed JSON without scheduling solver work", async () => {
  await withServer({ execute: async () => result }, async base => {
    const response = await fetch(base + "/v1/jobs", {
      method: "POST",
      headers: { authorization: "Bearer " + TOKEN, "content-type": "application/json" },
      body: "{invalid",
    });
    assert.equal(response.status, 400);
  });
});

test("times out a worker that does not finish before its execution deadline", async () => {
  await withServer({
    limits: { timeoutMs: 25 },
    execute: (_payload, { signal }) => new Promise(resolve => {
      signal.addEventListener("abort", () => resolve(result), { once: true });
    }),
  }, async base => {
    const created = await request(base, "/v1/jobs", "POST", envelope);
    const { id } = await created.json();
    for (let i = 0; i < 30; i += 1) {
      const snapshot = await (await request(base, "/v1/jobs/" + id)).json();
      if (snapshot.status === "timed_out") { assert.equal(snapshot.error.code, "SOLVER_TIMEOUT"); return; }
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.fail("job did not enter timed_out state");
  });
});

test("applies queue backpressure when active and queued capacity are exhausted", async () => {
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  await withServer({
    limits: { timeoutMs: 40, maxConcurrent: 1, maxQueued: 1 },
    execute: (_payload, { signal }) => new Promise(resolve => {
      started();
      signal.addEventListener("abort", () => resolve(result), { once: true });
    }),
  }, async base => {
    const first = await request(base, "/v1/jobs", "POST", envelope);
    assert.equal(first.status, 202);
    await ready;
    const second = await request(base, "/v1/jobs", "POST", envelope);
    assert.equal(second.status, 202);
    const third = await request(base, "/v1/jobs", "POST", envelope);
    assert.equal(third.status, 429);
  });
});


test("requires durable job storage instead of silently falling back to process memory", () => {
  assert.throws(() => createPyniteJobService({ token: TOKEN, image: IMAGE, execute: async () => result }), /durable execution jobStore/);
});

test("persists terminal solver results and provenance in the job store", async () => {
  const jobStore = createMemoryJobStore();
  await withServer({ jobStore, execute: async () => result }, async base => {
    const created = await request(base, "/v1/jobs", "POST", envelope);
    const { id } = await created.json();
    for (let i = 0; i < 30; i += 1) {
      const snapshot = await (await request(base, "/v1/jobs/" + id)).json();
      if (snapshot.status === "completed") {
        const stored = await jobStore.get(id);
        assert.equal(stored.status, "completed");
        assert.equal(stored.result.provenance.inputSha256, stored.inputSha256);
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 5));
    }
    assert.fail("durable job did not complete");
  });
});

test("marks abandoned queued and running jobs failed on service restart", async () => {
  const jobStore = createMemoryJobStore();
  const createdAt = new Date().toISOString();
  await jobStore.create({
    id: "6d9f7c62-a7d5-4fd0-98e4-1c81b8eaf6e0",
    createdAt,
    inputSha256: "a".repeat(64),
    envelope,
  });
  await withServer({ jobStore, execute: async () => result }, async base => {
    const snapshot = await (await request(base, "/v1/jobs/6d9f7c62-a7d5-4fd0-98e4-1c81b8eaf6e0")).json();
    assert.equal(snapshot.status, "failed");
    assert.equal(snapshot.error.code, "WORKER_RESTARTED");
  });
});

test("external-worker mode persists queued work without dispatching in the API process", async () => {
  let executed = false;
  const queue = { async cancel() { return true; } };
  await withServer({
    externalWorkers: true,
    workerQueue: queue,
    execute: async () => { executed = true; return result; },
  }, async base => {
    const created = await request(base, "/v1/jobs", "POST", envelope);
    assert.equal(created.status, 202);
    const receipt = await created.json();
    assert.equal(receipt.status, "queued");
    const snapshot = await (await request(base, "/v1/jobs/" + receipt.id)).json();
    assert.equal(snapshot.status, "queued");
    assert.equal(executed, false);
    const cancelled = await request(base, "/v1/jobs/" + receipt.id, "DELETE");
    assert.equal(cancelled.status, 202);
  });
});
