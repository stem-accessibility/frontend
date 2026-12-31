// Asking the AI model to write the alt text and long description of one picture. One call, made only
// when the person presses "Write it for me" (the server refuses it without `allow_llm`).
import { ApiError, apiUpload } from "../../lib/api";
import { pollJob } from "../circuits/circuits";

/** What the server answers. Nothing is saved by this call: the person reads and edits the words first. */
export type WrittenDescription = { short_alt: string; summary: string };

export async function writeDescription(file: File, opts: { signal?: AbortSignal } = {}): Promise<WrittenDescription> {
  const form = new FormData();
  form.append("file", file);
  // Pressing the button is the agreement for this one picture; it is never remembered or assumed.
  form.append("allow_llm", "true");
  const job = await apiUpload<{ job_id: number }>("/jobs/describe-image", form);
  return pollJob<WrittenDescription>(job.job_id, opts);
}

/** Why it did not work, in the server's own words (they are written for people), or a plain fallback. */
export function writeProblem(e: unknown): string {
  if (e instanceof ApiError) return e.detail;
  if (e instanceof Error && e.message) return e.message;
  return "Something went wrong. Please try again, or write the description yourself.";
}

/** A picture kept as a data URL, as a File again (so it can be looked at by the model like a chosen one). */
export function dataUrlToFile(dataUrl: string, name: string): File | null {
  const m = /^data:([^;,]+)(;base64)?,(.*)$/s.exec(dataUrl);
  if (!m) return null;
  try {
    const raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3]);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new File([bytes], name, { type: m[1] });
  } catch {
    return null;
  }
}
