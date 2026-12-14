// Talking to the backend's circuit routes (see the backend's docs/circuits.md).
//
// Reading and changing a circuit run as jobs: start one, then poll /jobs/<id>. Nothing is saved
// until the page saves through POST or PUT /flowcharts, where the server rebuilds every view from
// the netlist again.

import { ApiError, apiFetch, apiUpload, publicFetch } from "../lib/api";
import type { CircuitData, CircuitOptions, CircuitResult, Netlist } from "../types/circuit";
import type { FlowchartData } from "../types/types";

export type JobStatus = "queued" | "running" | "done" | "failed";
type Job<T> = { status: JobStatus; result: T | null; error: string | null };

const POLL_MS = 1500;
/** The backend treats a job as stuck after JOB_TIMEOUT_SECONDS (15 minutes); stop waiting then. */
const POLL_LIMIT_MS = 15 * 60 * 1000;

export const JOB_TOO_LONG = "This is taking much longer than it should. Please try again.";

const stopped = () => new DOMException("Stopped", "AbortError");

/** Wait `ms`, or until `signal` aborts (then reject). */
function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(stopped());
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(stopped());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** True for the rejection pollJob and the services give when their `signal` stops them. */
export const isStopped = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

/**
 * Poll a job until it finishes. Resolves with its result; rejects with the job's own error
 * message, which the server writes for people to read. `signal` stops polling at once (the page
 * that started the job was left), and polling gives up after `limitMs`.
 */
export async function pollJob<T>(
  jobId: number,
  {
    signal,
    intervalMs = POLL_MS,
    limitMs = POLL_LIMIT_MS,
  }: { signal?: AbortSignal; intervalMs?: number; limitMs?: number } = {}
): Promise<T> {
  const giveUpAt = Date.now() + limitMs;
  for (;;) {
    if (signal?.aborted) throw stopped();
    const path = `/jobs/${jobId}`;
    const job = await (signal ? apiFetch<Job<T>>(path, { signal }) : apiFetch<Job<T>>(path));
    if (signal?.aborted) throw stopped();
    if (job.status === "done") return job.result as T;
    if (job.status === "failed") throw new Error(job.error || "The job failed.");
    if (Date.now() >= giveUpAt) throw new Error(JOB_TOO_LONG);
    await wait(intervalMs, signal);
  }
}

/**
 * What circuit reading can do here. Rejects when the backend has no circuit routes (an older
 * deployment): the page then hides circuits instead of offering something that can't work.
 */
export function getCircuitOptions(): Promise<CircuitOptions> {
  return publicFetch<CircuitOptions>("/circuits/options", { timeoutMs: 20000 }).then((o) => {
    if (!o || typeof o.available !== "boolean") throw new Error("No circuit support on this server");
    return o;
  });
}

/** Send a picture of a circuit to be read. Resolves with the job id. */
export async function startCircuitRead(file: File): Promise<number> {
  const form = new FormData();
  form.append("file", file);
  const job = await apiUpload<{ job_id: number }>("/jobs/process-circuit", form);
  return job.job_id;
}

/** Read a picture of a circuit: upload, then wait for the job. */
export async function readCircuit(file: File, opts: { signal?: AbortSignal } = {}): Promise<CircuitResult> {
  const jobId = await startCircuitRead(file);
  return pollJob<CircuitResult>(jobId, opts);
}

/**
 * Change a circuit with an instruction in words ("make G2 an OR gate"). `netlist` is the editor's
 * current, possibly unsaved, netlist; without it the saved one is changed. Nothing is saved.
 */
export async function editCircuitInWords(
  flowchartId: string,
  instruction: string,
  netlist?: Netlist,
  opts: { signal?: AbortSignal } = {}
): Promise<CircuitResult> {
  const job = await apiFetch<{ job_id: number }>(
    `/flowcharts/${encodeURIComponent(flowchartId)}/circuit/edit`,
    { method: "POST", json: { instruction, ...(netlist ? { netlist } : {}) } }
  );
  return pollJob<CircuitResult>(job.job_id, opts);
}

/** Every view rebuilt from an edited netlist, without saving (and without the TeX preview). */
export async function previewCircuit(netlist: Netlist, flowchartId?: string | null): Promise<FlowchartData> {
  const r = await apiFetch<{ json_data: FlowchartData }>("/circuits/preview", {
    method: "POST",
    json: { json_data: { circuit: { netlist } }, ...(flowchartId ? { flowchart_id: flowchartId } : {}) },
  });
  return r.json_data;
}

/** The json_data to send when saving: the netlist and the description; the server builds the rest. */
export function circuitSavePayload(circuit: CircuitData) {
  return { circuit: { netlist: circuit.netlist, description: circuit.description, meta: circuit.meta } };
}

/** The list of problems a refused circuit came back with, or the error's message. */
export function circuitProblems(e: unknown): string[] {
  if (e instanceof ApiError) {
    const p = e.payload as { problems?: unknown } | null;
    if (Array.isArray(p?.problems) && p.problems.every((x) => typeof x === "string")) return p.problems;
    return [e.detail];
  }
  return [e instanceof Error ? e.message : String(e)];
}

export { circuitOf } from "../lib/circuitData";

const PROVIDERS: Record<string, string> = {
  anthropic: "Anthropic",
  google: "Google",
  openai: "OpenAI",
  "meta-llama": "Meta",
  mistralai: "Mistral",
};

/**
 * An OpenRouter model id as people say it: "anthropic/claude-haiku-5.5" becomes
 * "Anthropic’s Claude Haiku 5.5". Used in the notice that says where a picture is sent.
 */
export function modelDisplayName(model: string | null | undefined): string {
  if (!model?.trim()) return "an AI model";
  const [provider, ...rest] = model.trim().split("/");
  const id = rest.join("/") || provider;
  const name = id
    .replace(/:.*$/, "")
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => (/^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ");
  const who = rest.length ? PROVIDERS[provider.toLowerCase()] ?? provider : "";
  return who ? `${who}’s ${name}` : name;
}
