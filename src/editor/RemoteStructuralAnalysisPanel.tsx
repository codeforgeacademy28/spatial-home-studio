import { useEffect, useRef, useState } from "react";
import { createStructuralAnalysisClient, type StructuralAnalysisJob, type StructuralAnalysisSelection } from "../domain/structural-analysis-client";
import { ENGINEERING_DISCLAIMER, ENGINEERING_STATUS_LABEL } from "../domain/engineering-status";

const client = createStructuralAnalysisClient();
const terminal = new Set(["completed", "failed", "cancelled", "timed_out", "stale"]);

export function RemoteStructuralAnalysisPanel({ projectId, selection, enabled = true }: {
  projectId: string;
  selection: StructuralAnalysisSelection | null;
  enabled?: boolean;
}) {
  const [job, setJob] = useState<StructuralAnalysisJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pollAttempts, setPollAttempts] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => controllerRef.current?.abort(), []);
  useEffect(() => {
    if (!job?.id || terminal.has(job.status)) return;
    if (pollAttempts >= 40) {
      setError("Polling deadline reached. The durable job may still be running; reopen this project and check the job again.");
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    const delayMs = Math.min(16_000, 1_000 * 2 ** Math.min(pollAttempts, 4));
    const timer = window.setTimeout(async () => {
      try {
        const next = await client.get(job.id, controller.signal);
        setJob(next);
        setError(null);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to poll structural analysis.");
      } finally {
        if (!controller.signal.aborted) setPollAttempts(attempt => attempt + 1);
      }
    }, delayMs);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [job?.id, job?.status, pollAttempts]);
  async function submit() {
    if (!selection) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setBusy(true); setError(null); setJob(null); setPollAttempts(0);
    try { setJob(await client.submit(projectId, selection, controller.signal)); }
    catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Unable to submit structural analysis."); }
    finally { setBusy(false); }
  }
  async function cancel() {
    if (!job?.id) return;
    const controller = new AbortController();
    try { setJob(await client.cancel(job.id, controller.signal)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Unable to cancel structural analysis."); }
  }
  return <div style={{ border: "1px solid #dce3da", borderRadius: 6, padding: 9, marginTop: 9 }}>
    <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: ".06em", color: "#536258" }}>REMOTE DURABLE ANALYSIS</div>
    <div style={{ fontSize: 10, color: "#69756b", lineHeight: 1.45, margin: "5px 0 8px" }}>Uses the same-origin authenticated project gateway. The server must authorize this project and rebuild the solver plan from persisted canonical data.</div><div role="note" style={{ fontSize: 10, color: "#805326", lineHeight: 1.5, padding: 8, border: "1px solid #e8d7b8", borderRadius: 5, background: "#fffaf1" }}><strong>{ENGINEERING_STATUS_LABEL}</strong><div>{ENGINEERING_DISCLAIMER}</div></div>
    <button type="button" disabled={!enabled || !selection || busy || (job !== null && !terminal.has(job.status))} onClick={submit} style={{ width: "100%", padding: "7px 8px", border: "1px solid #cbd6ca", borderRadius: 5, background: "#f4f7f2", color: "#29382f", fontSize: 11, opacity: !enabled || !selection || busy ? .5 : 1 }}>
      {busy ? "Submitting…" : "Submit remote analysis"}
    </button>
    {job && <div role="status" style={{ fontSize: 11, color: "#536258", marginTop: 7 }}>Job {job.id.slice(0, 8)} · {job.status}
      {job.status === "completed" && <>
        <div>Result received · independent approval not implied.</div>
        {job.inputSha256 && <div style={{ overflowWrap: "anywhere" }}>Input SHA-256: {job.inputSha256}</div>}
        {job.result && typeof job.result === "object" && "solver" in job.result && <div>Solver: {String((job.result as { solver?: { id?: string; version?: string; sourceRevision?: string } }).solver?.id ?? "unknown")} {(job.result as { solver?: { version?: string } }).solver?.version ?? ""}</div>}
        {job.result && typeof job.result === "object" && "provenance" in job.result && <div>Worker provenance recorded · source revision {(job.result as { provenance?: { solver?: { sourceRevision?: string } } }).provenance?.solver?.sourceRevision ?? "not supplied"}</div>}
      </>}
      {job.error && <div role="alert" style={{ color: "#9a3d32" }}>{job.error.code}: {job.error.message}</div>}
      {job.message && <div>{job.message}</div>}
      {!terminal.has(job.status) && <button type="button" onClick={cancel} style={{ ...{ width: "100%", padding: "6px", marginTop: 6, border: "1px solid #d9c8c4", borderRadius: 5, background: "#fff8f6", color: "#8d4138", fontSize: 11 } }}>Cancel job</button>}
    </div>}
    {error && <div role="alert" style={{ color: "#9a3d32", fontSize: 10, marginTop: 6 }}>{error}</div>}
    {!enabled && <div style={{ fontSize: 10, color: "#9a6427", marginTop: 6 }}>Remote gateway is disabled by the application configuration.</div>}
  </div>;
}
