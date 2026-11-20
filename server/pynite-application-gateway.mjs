import { createServer } from "node:http";
import { createHash } from "node:crypto";

const MAX_BODY_BYTES = 16 * 1024;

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

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("Request body too large"), { statusCode: 413 });
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw Object.assign(new Error("Request body must be valid JSON"), { statusCode: 400 }); }
}

function validSelection(value) {
  return value && typeof value === "object" && !Array.isArray(value) &&
    (value.kind === "load-case" || value.kind === "load-combination") &&
    typeof value.id === "string" && value.id.trim().length > 0 && value.id.length <= 200;
}

/**
 * Same-origin application gateway. Identity, project authorization and canonical
 * model-plan construction are injected by the host application; the service
 * credential never leaves this server boundary.
 */
export function createPyniteApplicationGateway({
  serviceUrl,
  serviceToken,
  resolvePrincipal,
  authorizeProject,
  buildAuthorizedPlan,
  fetchImpl = fetch,
  requestTimeoutMs = 10_000,
} = {}) {
  let parsedServiceUrl;
  try { parsedServiceUrl = new URL(serviceUrl); } catch { throw new Error("A valid private PyNite service URL is required"); }
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(parsedServiceUrl.hostname);
  if ((parsedServiceUrl.protocol !== "https:" && !(parsedServiceUrl.protocol === "http:" && loopback)) ||
      parsedServiceUrl.username || parsedServiceUrl.password || parsedServiceUrl.search || parsedServiceUrl.hash) {
    throw new Error("PyNite service URL must use HTTPS or loopback HTTP and cannot contain credentials, query or fragment");
  }
  if (typeof serviceToken !== "string" || serviceToken.length < 32) throw new Error("A server-side PyNite service token is required");
  if (typeof resolvePrincipal !== "function" || typeof authorizeProject !== "function" ||
      typeof buildAuthorizedPlan !== "function") {
    throw new Error("Identity, project authorization and canonical plan builder adapters are required");
  }

  const ownedJobs = new Map();
  const server = createServer(async (request, response) => {
    let principal;
    try { principal = await resolvePrincipal(request); }
    catch { send(response, 401, { error: { code: "AUTHENTICATION_FAILED", message: "Authentication could not be established" } }); return; }
    if (!principal || typeof principal.subject !== "string" || !principal.subject) {
      send(response, 401, { error: { code: "UNAUTHENTICATED", message: "Sign in is required" } });
      return;
    }

    const url = new URL(request.url || "/", "http://localhost");
    const submit = url.pathname.match(/^\/api\/projects\/([A-Za-z0-9_-]{1,128})\/structural-analysis\/jobs$/);
    const jobRoute = url.pathname.match(/^\/api\/structural-analysis\/jobs\/([0-9a-f-]{36})$/i);

    if (request.method === "POST" && submit) {
      const projectId = submit[1];
      try {
        if (!await authorizeProject(principal, projectId, "structural-analysis:write")) {
          send(response, 403, { error: { code: "PROJECT_FORBIDDEN", message: "You cannot run structural analysis for this project" } });
          return;
        }
        const body = await readBody(request);
        if (!validSelection(body?.selection)) {
          send(response, 400, { error: { code: "INVALID_ANALYSIS_SELECTION", message: "Select an explicit load case or load combination" } });
          return;
        }
        // Build from trusted persisted project state; never accept a client-authored solver plan.
        const envelope = await buildAuthorizedPlan(principal, projectId, body.selection);
        if (!envelope || envelope.protocolVersion !== 1 || !envelope.plan) {
          send(response, 422, { error: { code: "MODEL_NOT_ANALYSIS_READY", message: "The authorized project model could not produce a valid solver plan" } });
          return;
        }
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
        let upstream;
        try {
          upstream = await fetchImpl(new URL("/v1/jobs", serviceUrl), {
            method: "POST",
            headers: { authorization: "Bearer " + serviceToken, "content-type": "application/json" },
            body: JSON.stringify(envelope),
            signal: controller.signal,
          });
        } finally { clearTimeout(timer); }
        const payload = await upstream.json().catch(() => null);
        if (!upstream.ok) {
          send(response, upstream.status, payload?.error ? payload : { error: { code: "SOLVER_SERVICE_REJECTED", message: "Solver service rejected the job" } });
          return;
        }
        if (!payload || typeof payload.id !== "string") {
          send(response, 502, { error: { code: "SOLVER_SERVICE_PROTOCOL_ERROR", message: "Solver service returned an invalid job receipt" } });
          return;
        }
        ownedJobs.set(payload.id, { subject: principal.subject, projectId, selection: body.selection, createdAt: new Date().toISOString(), invalidated: false });
        send(response, 202, { id: payload.id, status: payload.status, inputSha256: payload.inputSha256 });
      } catch (error) {
        const status = error?.statusCode || (error?.name === "AbortError" ? 504 : 502);
        send(response, status, { error: { code: status === 504 ? "SOLVER_SERVICE_TIMEOUT" : "GATEWAY_ERROR", message: status === 504 ? "Solver service did not accept the request before the gateway deadline" : String(error?.message || "Gateway request failed").slice(0, 500) } });
      }
      return;
    }

    if (jobRoute && (request.method === "GET" || request.method === "DELETE")) {
      const id = jobRoute[1];
      const ownership = ownedJobs.get(id);
      if (!ownership || ownership.subject !== principal.subject) {
        send(response, 404, { error: { code: "JOB_NOT_FOUND", message: "Job does not exist or is not accessible" } });
        return;
      }
      let projectPermission = false;
      try {
        projectPermission = await authorizeProject(
          principal,
          ownership.projectId,
          request.method === "DELETE" ? "structural-analysis:cancel" : "structural-analysis:read",
        );
      } catch {
        send(response, 503, { error: { code: "PROJECT_AUTHORIZATION_UNAVAILABLE", message: "Project authorization could not be verified" } });
        return;
      }
      if (!projectPermission) {
        send(response, 404, { error: { code: "JOB_NOT_FOUND", message: "Job does not exist or is not accessible" } });
        return;
      }
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
        let upstream;
        try {
          upstream = await fetchImpl(new URL("/v1/jobs/" + id, serviceUrl), {
            method: request.method,
            headers: { authorization: "Bearer " + serviceToken },
            signal: controller.signal,
          });
        } finally { clearTimeout(timer); }
        const payload = await upstream.json().catch(() => null);
        if (!upstream.ok) {
          send(response, upstream.status, payload?.error ? payload : { error: { code: "SOLVER_SERVICE_ERROR", message: "Solver service request failed" } });
          return;
        }
        if (request.method === "GET" && !ownership.invalidated) {
          try {
            const currentEnvelope = await buildAuthorizedPlan(principal, ownership.projectId, ownership.selection);
            const currentInputSha256 = createHash("sha256").update(JSON.stringify(currentEnvelope)).digest("hex");
            if (!payload || typeof payload.inputSha256 !== "string" || currentInputSha256 !== payload.inputSha256) {
              ownership.invalidated = true;
            }
          } catch {
            // If the current authorized model cannot be rebuilt, never expose an old result.
            ownership.invalidated = true;
          }
          if (ownership.invalidated) {
            if (payload && ["queued", "running"].includes(payload.status)) {
              try {
                await fetchImpl(new URL("/v1/jobs/" + id, serviceUrl), {
                  method: "DELETE",
                  headers: { authorization: "Bearer " + serviceToken },
                });
              } catch {}
            }
            send(response, 200, {
              id,
              status: "stale",
              stale: true,
              result: null,
              message: "The project analysis inputs changed after this job was submitted. Submit a new analysis to obtain current results.",
            });
            return;
          }
        }
        if (request.method === "GET" && ownership.invalidated) {
          send(response, 200, { id, status: "stale", stale: true, result: null });
          return;
        }
        send(response, upstream.status, payload ?? { error: { code: "SOLVER_SERVICE_PROTOCOL_ERROR", message: "Solver service returned invalid JSON" } });
      } catch (error) {
        send(response, error?.name === "AbortError" ? 504 : 502, {
          error: { code: error?.name === "AbortError" ? "SOLVER_SERVICE_TIMEOUT" : "GATEWAY_ERROR", message: "Solver service could not complete the request" },
        });
      }
      return;
    }

    send(response, 404, { error: { code: "NOT_FOUND", message: "Route not found" } });
  });
  return server;
}
