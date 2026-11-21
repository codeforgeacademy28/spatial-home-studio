import { describe, expect, it, vi } from "vitest";
import { createStructuralAnalysisClient, StructuralAnalysisApiError } from "./structural-analysis-client";

describe("structural analysis same-origin client", () => {
  it("submits only a selection and never exposes solver credentials", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "123e4567-e89b-42d3-a456-426614174000", status: "queued" }), { status: 202 }));
    const client = createStructuralAnalysisClient({ fetchImpl });
    await client.submit("project_1", { kind: "load-case", id: "LC1" });
    expect(fetchImpl).toHaveBeenCalledWith("/api/projects/project_1/structural-analysis/jobs", expect.objectContaining({
      method: "POST", credentials: "same-origin", body: JSON.stringify({ selection: { kind: "load-case", id: "LC1" } }),
    }));
    expect(JSON.stringify(fetchImpl.mock.calls)).not.toContain("Bearer");
  });

  it("polls and cancels same-origin job routes", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ id: "123e4567-e89b-42d3-a456-426614174000", status: "running" }), { status: 200 }));
    const client = createStructuralAnalysisClient({ fetchImpl });
    await client.get("123e4567-e89b-42d3-a456-426614174000");
    await client.cancel("123e4567-e89b-42d3-a456-426614174000");
    expect(fetchImpl.mock.calls[0][0]).toBe("/api/structural-analysis/jobs/123e4567-e89b-42d3-a456-426614174000");
    expect(fetchImpl.mock.calls[1][1].method).toBe("DELETE");
  });

  it("rejects invalid IDs and exposes structured gateway errors", async () => {
    const client = createStructuralAnalysisClient({ fetchImpl: vi.fn() });
    await expect(client.get("../secret")).rejects.toThrow(/Invalid analysis job ID/);
    const failing = createStructuralAnalysisClient({ fetchImpl: vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: "PROJECT_FORBIDDEN", message: "Denied" } }), { status: 403 })) });
    await expect(failing.get("123e4567-e89b-42d3-a456-426614174000")).rejects.toMatchObject({ status: 403, code: "PROJECT_FORBIDDEN" } satisfies Partial<StructuralAnalysisApiError>);
  });
});
