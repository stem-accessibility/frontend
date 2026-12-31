// Reading a chosen picture and saving it as a STEM image, for Upload. Each function reports what it is
// doing through `onStatus`, saves the STEM image, and returns where to go. Nothing here touches the page.
import { ApiError, apiFetch, apiUpload } from "../../lib/api";
import { logResearchEvent } from "../../lib/logResearchEvent";
import { clearLatestDiagramCache } from "../../lib/editorCache";
import type { Sharing } from "../../lib/sharing";
import type { DiagramType } from "../../imageTypes/diagramTypes";
import type { FlowchartData } from "../../types/types";
import type { CircuitResult } from "../circuits/circuit";
import { isStopped, pollJob, startCircuitRead } from "../circuits/circuits";

export type ReadOptions = {
  file: File;
  name: string;
  sharing: Sharing;
  /** Keep the original picture with the STEM image (false: it is not saved at all). */
  keepImage: boolean;
  /** Show the kept picture on the shared page. */
  imagePublic: boolean;
  signal?: AbortSignal;
  onStatus: (text: string) => void;
};

export type ReadDone = { id: string; state?: unknown };

type JobResult = {
  mermaid_json?: FlowchartData;
  image_data_url?: string;
  image_mime?: string;
} | null;

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read the picture."));
    reader.readAsDataURL(file);
  });
}

/** The reason to show a person for a failed read: the server's own words when it has them. */
export function readFailure(e: unknown, fallback: string): string {
  if (e instanceof ApiError) return e.detail || fallback;
  if (e instanceof Error && e.message) return e.message;
  return fallback;
}

export { isStopped };

/** Flowchart, tree, binary tree, linked list: text read from the picture, arrows worked out by the AI model. */
export async function readFlowchartPicture(o: ReadOptions & { type: DiagramType }): Promise<ReadDone> {
  const { file, name, sharing, keepImage, imagePublic, signal, onStatus, type } = o;
  onStatus("Uploading the picture…");
  const formData = new FormData();
  formData.append("file", file);
  const job = await apiUpload<{ job_id: number }>("/jobs/process-upload", formData);
  logResearchEvent({
    event_type: "Upload_Image",
    editor_mode: "image",
    success: true,
    event_data: {
      source_page: "UploadPage",
      file_name: file.name,
      file_type: file.type,
      file_size_bytes: file.size,
      upload_job_id: job.job_id,
    },
  });
  onStatus("Reading the picture…");
  const result = await pollJob<JobResult>(job.job_id, { signal });
  if (signal?.aborted) throw new DOMException("Stopped", "AbortError");
  if (!result?.mermaid_json) throw new Error("We couldn’t read that picture. Please try again.");

  onStatus("Saving…");
  const imageDataUrl = keepImage ? result.image_data_url || (await readAsDataUrl(file)) : null;
  const created = await apiFetch<{ flowchart_id: string }>("/flowcharts", {
    method: "POST",
    json: {
      json_data: result.mermaid_json,
      ...(imageDataUrl
        ? { image_data_url: imageDataUrl, image_mime: result.image_mime || file.type || "image/png" }
        : {}),
      title: name.trim(),
      flowchart_type: type,
      sharing,
      image_public: keepImage && imagePublic,
    },
    signal,
  });
  logResearchEvent({
    event_type: "Create_Image",
    editor_mode: "image",
    flowchart_id: created.flowchart_id,
    success: true,
    event_data: {
      source_page: "UploadPage",
      file_name: file.name,
      node_count: result.mermaid_json.nodes.length,
      edge_count: result.mermaid_json.edges.length,
      upload_job_id: job.job_id,
      sharing,
      diagram_type: type,
    },
  });
  clearLatestDiagramCache();
  return { id: created.flowchart_id };
}

/** A plain picture with the words the person wrote for it: nothing is read, nothing is sent to a model. */
export async function saveDescribedImage(o: {
  file: File;
  name: string;
  altText: string;
  longDescription: string;
  sharing: Sharing;
  imagePublic: boolean;
  signal?: AbortSignal;
}): Promise<ReadDone> {
  const imageDataUrl = await readAsDataUrl(o.file);
  const created = await apiFetch<{ flowchart_id: string }>("/flowcharts", {
    method: "POST",
    json: {
      // A described image has no data of its own: only the title, alt text, long description and picture.
      json_data: {},
      title: o.name.trim(),
      short_alt: o.altText.trim(),
      summary: o.longDescription.trim(),
      flowchart_type: "described",
      sharing: o.sharing,
      image_data_url: imageDataUrl,
      image_mime: o.file.type,
      image_public: o.imagePublic,
    },
    signal: o.signal,
  });
  logResearchEvent({
    event_type: "Create_Described",
    editor_mode: "image",
    flowchart_id: created.flowchart_id,
    success: true,
    event_data: { source_page: "CreatePage", file_type: o.file.type, file_size_bytes: o.file.size, sharing: o.sharing },
  });
  clearLatestDiagramCache();
  return { id: created.flowchart_id };
}

/** A logic circuit, read from the picture by the AI model. */
export async function readCircuitPicture(o: ReadOptions): Promise<ReadDone> {
  const { file, name, sharing, keepImage, imagePublic, signal, onStatus } = o;
  onStatus("Uploading the picture…");
  const job = await startCircuitRead(file);
  onStatus("Reading the circuit. This usually takes under a minute…");
  const result = await pollJob<CircuitResult>(job, { signal });
  if (signal?.aborted) throw new DOMException("Stopped", "AbortError");

  onStatus("Saving…");
  const imageDataUrl = keepImage ? await readAsDataUrl(file) : null;
  const created = await apiFetch<{ flowchart_id: string }>("/flowcharts", {
    method: "POST",
    json: {
      json_data: result.json_data,
      title: name.trim(),
      summary: result.summary,
      short_alt: result.short_alt,
      flowchart_type: "circuit",
      sharing,
      ...(imageDataUrl ? { image_data_url: imageDataUrl, image_mime: file.type } : {}),
      image_public: keepImage && imagePublic,
    },
    signal,
  });
  logResearchEvent({
    event_type: "Create_Circuit",
    editor_mode: "image",
    flowchart_id: created.flowchart_id,
    success: true,
    event_data: {
      source_page: "UploadPage",
      diagram_type: "circuit",
      upload_job_id: job,
      gate_count: result.json_data.circuit.netlist.gates.length,
      warning_count: result.warnings.length,
      sharing,
    },
  });
  clearLatestDiagramCache();
  return { id: created.flowchart_id, state: { circuitWarnings: result.warnings } };
}
