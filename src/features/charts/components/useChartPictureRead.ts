// Reading a chart picture into a table. Started once, when the page opens with a picture. The choice of
// reader was made on Upload ("local" = the built-in reader only; "ai" = the AI model may be used).
import { useEffect, useRef, useState } from "react";
import { apiFetch, apiUpload } from "../../../lib/api";
import { guestFetch } from "../../../lib/guest";
import { requestPlan } from "./chartExtractionPolicy";

export interface ChartExtractionResult {
  dataset: { columns: string[]; rows: Record<string, string | number | null>[]; name?: string | null };
  config: {
    preset?: string | null;
    title?: string | null;
    xLabel?: string | null;
    yLabel?: string | null;
  };
  spec: Record<string, unknown> | null;
  extractor: "unichart" | "llm";
  sent_to_ai_model: boolean;
  values_are_estimated: boolean;
  warnings: string[];
}

export type PictureRead = {
  phase: "idle" | "reading" | "done" | "failed";
  /** One short sentence for what is happening now, or the reason it failed. */
  text: string;
  warnings: string[];
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForJob(jobId: number): Promise<ChartExtractionResult> {
  for (let i = 0; i < 120; i++) {
    const job = await apiFetch<{
      status: "queued" | "running" | "done" | "failed";
      result: ChartExtractionResult | null;
      error: string | null;
    }>(`/jobs/${jobId}`);
    if (job.status === "done" && job.result) return job.result;
    if (job.status === "failed") throw new Error(job.error || "The chart could not be read.");
    await sleep(1500);
  }
  throw new Error("Reading the chart took too long. Please try again.");
}

function messageOf(e: unknown, fallback: string) {
  // apiFetch errors look like "400 BAD REQUEST: <server message>"; show only the message.
  const raw = e instanceof Error ? e.message : "";
  return raw.replace(/^\d{3}[^:]*:\s*/, "") || fallback;
}

export function useChartPictureRead(opts: {
  file: File | null;
  choice: "local" | "ai";
  signedIn: boolean;
  authLoading: boolean;
  onExtracted: (result: ChartExtractionResult, file: File) => void;
}): PictureRead {
  const { file, choice, signedIn, authLoading, onExtracted } = opts;
  const [state, setState] = useState<PictureRead>({
    phase: file ? "reading" : "idle",
    text: file ? (authLoading ? "Checking sign-in." : "Processing the chart.") : "",
    warnings: [],
  });
  const started = useRef(false);
  const onExtractedRef = useRef(onExtracted);
  onExtractedRef.current = onExtracted;

  useEffect(() => {
    if (!file || authLoading || started.current) return;
    started.current = true;
    (async () => {
      try {
        const form = new FormData();
        form.append("file", file);
        const plan = requestPlan(signedIn, choice === "ai");
        if (plan.allowLlmField !== null) form.append("allow_llm", plan.allowLlmField);
        let result: ChartExtractionResult;
        if (signedIn) {
          const job = await apiUpload<{ job_id: number }>(plan.endpoint, form);
          result = await waitForJob(job.job_id);
        } else {
          result = await guestFetch<ChartExtractionResult>(plan.endpoint, { method: "POST", body: form });
        }
        const rows = result.dataset.rows.length;
        const cols = result.dataset.columns.length;
        setState({
          phase: "done",
          text: `Read ${rows} ${rows === 1 ? "row" : "rows"} and ${cols} ${cols === 1 ? "column" : "columns"}. Check them against your picture.`,
          warnings: result.warnings,
        });
        onExtractedRef.current(result, file);
      } catch (e) {
        setState({ phase: "failed", text: messageOf(e, "The chart could not be read."), warnings: [] });
      }
    })();
  }, [file, choice, signedIn, authLoading]);

  return authLoading && file && state.phase === "reading"
    ? { ...state, text: "Checking sign-in." }
    : state;
}
