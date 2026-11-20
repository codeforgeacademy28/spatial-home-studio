import test from "node:test";
import assert from "node:assert/strict";
import { createPyniteApplicationGateway } from "./pynite-application-gateway.mjs";

const TOKEN = "application-gateway-test-secret-with-more-than-32-chars";
const SERVICE_URL = "http://127.0.0.1:8080";
const PRINCIPAL = { subject: "user-1" };

async function withGateway(options, run) {
  const server = createPyniteApplicationGateway({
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
