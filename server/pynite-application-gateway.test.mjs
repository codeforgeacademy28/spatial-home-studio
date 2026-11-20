import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createPyniteApplicationGateway } from "./pynite-application-gateway.mjs";

const TOKEN = "application-gateway-test-secret-with-more-than-32-chars";
const SERVICE_URL = "http://127.0.0.1:8080";
const PRINCIPAL = { subject: "user-1" };

function createTestJobStore() {
  const records = new Map();
  return {
    async create(record) { records.set(record.id, { ...record, invalidated: false }); },
    async get(id) { const value = records.get(id); return value ? structuredClone(value) : null; },
    async markStale(id) {
      const value = records.get(id);
      if (!value) return null;
      value.invalidated = true;
      return structuredClone(value);
    },
  };
}

async function withGateway(options, run) {
  const server = createPyniteApplicationGateway({
    jobStore: createTestJobStore(),
    serviceUrl: SERVICE_URL,
    serviceToken: TOKEN,
    resolvePrincipal: async () => PRINCIPAL,
    authorizeProject: async () => true,
    buildAuthorizedPlan: async () => ({ protocolVersion: 1, plan: { trusted: true } }),
    ...options,
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try { await run("http://127.0.0.1:" + server.address().port); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test("requires an authenticated principal", async () => {
  await withGateway({ resolvePrincipal: async () => null }, async base => {
    const response = await fetch(base + "/api/projects/p1/structural-analysis/jobs", { method: "POST" });
    assert.equal(response.status, 401);
  });
});

test("authorizes project access and builds solver input from trusted project state", async () => {
  let builderCalled = false;
  let forwardedAuthorization;
  await withGateway({
    buildAuthorizedPlan: async (principal, projectId, selection) => {
      builderCalled = principal.subject === "user-1" && projectId === "project-1" && selection.id === "service";
      return { protocolVersion: 1, plan: { trusted: true } };
    },
    fetchImpl: async (_url, options) => {
      forwardedAuthorization = options.headers.authorization;
      return new Response(JSON.stringify({ id: "11111111-1111-4111-8111-111111111111", status: "queued", inputSha256: "abc" }), { status: 202 });
    },
  }, async base => {
    const response = await fetch(base + "/api/projects/project-1/structural-analysis/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ selection: { kind: "load-combination", id: "service" }, plan: { forged: true } }),
    });
    assert.equal(response.status, 202);
    assert.equal(builderCalled, true);
    assert.equal(forwardedAuthorization, "Bearer " + TOKEN);
  });
});

test("rejects callers without project permission before invoking the solver", async () => {
  let serviceCalled = false;
  await withGateway({
    authorizeProject: async () => false,
    fetchImpl: async () => { serviceCalled = true; throw new Error("must not call"); },
  }, async base => {
    const response = await fetch(base + "/api/projects/project-1/structural-analysis/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ selection: { kind: "load-case", id: "dead" } }),
    });
    assert.equal(response.status, 403);
    assert.equal(serviceCalled, false);
  });
});

test("prevents another principal from reading a job receipt", async () => {
  let subject = "user-1";
  await withGateway({
    resolvePrincipal: async () => ({ subject }),
    fetchImpl: async url => {
      if (String(url).endsWith("/v1/jobs")) {
        return new Response(JSON.stringify({ id: "11111111-1111-4111-8111-111111111111", status: "queued" }), { status: 202 });
      }
      return new Response(JSON.stringify({ id: "11111111-1111-4111-8111-111111111111", status: "running" }), { status: 200 });
    },
  }, async base => {
    const created = await fetch(base + "/api/projects/project-1/structural-analysis/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ selection: { kind: "load-case", id: "dead" } }),
    });
    assert.equal(created.status, 202);
    subject = "user-2";
    const status = await fetch(base + "/api/structural-analysis/jobs/11111111-1111-4111-8111-111111111111");
    assert.equal(status.status, 404);
  });
});


test("marks a result stale and cancels a running job after project inputs change", async () => {
  let revision = 1;
  let cancelled = false;
  const envelope = () => ({ protocolVersion: 1, plan: { revision } });
  const submittedHash = createHash("sha256").update(JSON.stringify(envelope())).digest("hex");
  await withGateway({
    buildAuthorizedPlan: async () => envelope(),
    fetchImpl: async (url, options) => {
      if (options.method === "POST") {
        return new Response(JSON.stringify({
          id: "22222222-2222-4222-8222-222222222222",
          status: "queued",
          inputSha256: submittedHash,
        }), { status: 202 });
      }
      if (options.method === "DELETE") {
        cancelled = true;
        return new Response(JSON.stringify({ status: "cancelled" }), { status: 202 });
      }
      return new Response(JSON.stringify({
        id: "22222222-2222-4222-8222-222222222222",
        status: "running",
        inputSha256: submittedHash,
        result: { fabricated: true },
      }), { status: 200 });
    },
  }, async base => {
    const created = await fetch(base + "/api/projects/project-1/structural-analysis/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ selection: { kind: "load-case", id: "dead" } }),
    });
    assert.equal(created.status, 202);
    revision = 2;
    const status = await fetch(base + "/api/structural-analysis/jobs/22222222-2222-4222-8222-222222222222");
    const snapshot = await status.json();
    assert.equal(snapshot.status, "stale");
    assert.equal(snapshot.result, null);
    assert.equal(cancelled, true);
  });
});



test("suppresses stale results if the durable store reports a concurrent ownership deletion", async () => {
  let revision = 1;
  let cancelled = false;
  const records = new Map();
  const store = {
    async create(record) { records.set(record.id, { ...record, invalidated: false }); },
    async get(id) { return records.get(id) ?? null; },
    async markStale() { return null; },
  };
  const envelope = () => ({ protocolVersion: 1, plan: { revision } });
  const submittedHash = createHash("sha256").update(JSON.stringify(envelope())).digest("hex");
  await withGateway({
    jobStore: store,
    buildAuthorizedPlan: async () => envelope(),
    fetchImpl: async (_url, options) => {
      if (options.method === "POST") return new Response(JSON.stringify({
        id: "44444444-4444-4444-8444-444444444444", status: "queued", inputSha256: submittedHash,
      }), { status: 202 });
      if (options.method === "DELETE") { cancelled = true; return new Response(JSON.stringify({ status: "cancelled" }), { status: 202 }); }
      return new Response(JSON.stringify({
        id: "44444444-4444-4444-8444-444444444444", status: "running",
        inputSha256: submittedHash, result: { fabricated: true },
      }), { status: 200 });
    },
  }, async base => {
    const created = await fetch(base + "/api/projects/project-1/structural-analysis/jobs", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ selection: { kind: "load-case", id: "dead" } }),
    });
    assert.equal(created.status, 202);
    revision = 2;
    const response = await fetch(base + "/api/structural-analysis/jobs/44444444-4444-4444-8444-444444444444");
    const snapshot = await response.json();
    assert.equal(snapshot.status, "stale");
    assert.equal(snapshot.result, null);
    assert.equal(cancelled, true);
  });
});

test("requires a durable job store instead of process-local ownership", () => {
  assert.throws(() => createPyniteApplicationGateway({
    serviceUrl: SERVICE_URL,
    serviceToken: TOKEN,
    resolvePrincipal: async () => PRINCIPAL,
    authorizeProject: async () => true,
    buildAuthorizedPlan: async () => ({ protocolVersion: 1, plan: {} }),
  }), /durable job store/);
});

test("cancels an accepted solver job if durable ownership cannot be recorded", async () => {
  let cancelled = false;
  await withGateway({
    jobStore: { create: async () => { throw new Error("database offline"); }, get: async () => null, markStale: async () => null },
    fetchImpl: async (_url, options) => {
      if (options.method === "POST") return new Response(JSON.stringify({ id: "33333333-3333-4333-8333-333333333333", status: "queued" }), { status: 202 });
      if (options.method === "DELETE") { cancelled = true; return new Response(JSON.stringify({ status: "cancelled" }), { status: 202 }); }
      throw new Error("unexpected request");
    },
  }, async base => {
    const response = await fetch(base + "/api/projects/project-1/structural-analysis/jobs", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ selection: { kind: "load-case", id: "dead" } }),
    });
    assert.equal(response.status, 502);
    assert.equal(cancelled, true);
  });
});
