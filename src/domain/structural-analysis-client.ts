export type StructuralAnalysisSelection =
  | { kind: "load-case"; id: string }
  | { kind: "load-combination"; id: string };

export type StructuralAnalysisJob = {
  id: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled" | "timed_out" | "stale";
  createdAt?: string;
  startedAt?: string;
  finishedAt?: string;
  inputSha256?: string;
  result?: unknown;
  error?: { code: string; message: string };
  stale?: boolean;
  message?: string;
};

export class StructuralAnalysisApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = "StructuralAnalysisApiError";
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = payload?.error;
    throw new StructuralAnalysisApiError(response.status,
      typeof detail?.code === "string" ? detail.code : "STRUCTURAL_ANALYSIS_REQUEST_FAILED",
      typeof detail?.message === "string" ? detail.message : "Structural analysis request failed");
  }
  if (!payload || typeof payload !== "object") throw new StructuralAnalysisApiError(502, "INVALID_GATEWAY_RESPONSE", "Analysis gateway returned an invalid response");
  return payload as T;
}

/** Same-origin client. It never accepts or stores solver service credentials. */
export function createStructuralAnalysisClient({
  fetchImpl = fetch,
  basePath = "/api",
}: { fetchImpl?: typeof fetch; basePath?: string } = {}) {
  const root = basePath.replace(/\/$/, "");
  return Object.freeze({
    async submit(projectId: string, selection: StructuralAnalysisSelection, signal?: AbortSignal): Promise<StructuralAnalysisJob> {
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(projectId)) throw new Error("Invalid project ID");
      if (!selection || !["load-case", "load-combination"].includes(selection.kind) ||
          typeof selection.id !== "string" || !selection.id.trim() || selection.id.length > 200) throw new Error("An explicit load case or combination is required");
      return readResponse(await fetchImpl(`${root}/projects/${encodeURIComponent(projectId)}/structural-analysis/jobs`, {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ selection }), signal,
      }));
    },
    async get(jobId: string, signal?: AbortSignal): Promise<StructuralAnalysisJob> {
      if (!/^[0-9a-f-]{36}$/i.test(jobId)) throw new Error("Invalid analysis job ID");
      return readResponse(await fetchImpl(`${root}/structural-analysis/jobs/${jobId}`, {
        method: "GET", credentials: "same-origin", cache: "no-store",
        headers: { accept: "application/json" }, signal,
      }));
    },
    async cancel(jobId: string, signal?: AbortSignal): Promise<StructuralAnalysisJob> {
      if (!/^[0-9a-f-]{36}$/i.test(jobId)) throw new Error("Invalid analysis job ID");
      return readResponse(await fetchImpl(`${root}/structural-analysis/jobs/${jobId}`, {
        method: "DELETE", credentials: "same-origin", cache: "no-store",
        headers: { accept: "application/json" }, signal,
      }));
    },
  });
}
