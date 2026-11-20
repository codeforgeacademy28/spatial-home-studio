import { Pool } from "pg";
import { createPostgresPyniteJobStore } from "./pynite-job-store.mjs";
import { createPyniteApplicationGateway } from "./pynite-application-gateway.mjs";

const required = name => { const value = process.env[name]; if (!value) throw new Error(`${name} is required`); return value; };
const identityModule = await import(required("PYNITE_IDENTITY_ADAPTER_MODULE"));
const projectModule = await import(required("PYNITE_PROJECT_ADAPTER_MODULE"));
const planModule = await import(required("PYNITE_MODEL_PLAN_ADAPTER_MODULE"));
const resolvePrincipal = identityModule.resolvePrincipal ?? identityModule.default;
const authorizeProject = projectModule.authorizeProject;
const buildAuthorizedPlan = planModule.buildAuthorizedPlan;
if (typeof resolvePrincipal !== "function" || typeof authorizeProject !== "function" || typeof buildAuthorizedPlan !== "function") {
  throw new Error("Adapters must export resolvePrincipal, authorizeProject and buildAuthorizedPlan; gateway will not start with incomplete identity/project adapters");
}
const pool = new Pool({ connectionString: required("DATABASE_URL"), max: 12, connectionTimeoutMillis: 10_000, application_name: "spatial-home-studio-pynite-gateway" });
const jobStore = createPostgresPyniteJobStore({ pool });
const server = createPyniteApplicationGateway({
  serviceUrl: required("PYNITE_SERVICE_URL"),
  serviceToken: required("PYNITE_SERVICE_TOKEN"),
  resolvePrincipal,
  authorizeProject,
  buildAuthorizedPlan,
  jobStore,
});
const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? "0.0.0.0";
server.on("error", async error => { process.stderr.write(`[pynite-gateway] ${error.stack ?? error}\n`); await pool.end(); process.exitCode = 1; });
server.listen(port, host, () => process.stderr.write(`[pynite-gateway] listening on ${host}:${port}\n`));
async function shutdown(signal) {
  process.stderr.write(`[pynite-gateway] received ${signal}; closing listener\n`);
  server.close(async () => { await pool.end(); process.exit(0); });
}
process.once("SIGTERM", () => void shutdown("SIGTERM"));
process.once("SIGINT", () => void shutdown("SIGINT"));
