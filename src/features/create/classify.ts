// Finding what kind of figure a picture is, before it is read. One call to the AI model, made only
// when the person presses "Find the type" (the server refuses it without `allow_llm`).
import { apiUpload } from "../../lib/api";
import { pollJob } from "../circuits/circuits";
import type { DiagramType } from "../../imageTypes/diagramTypes";

/** What the server answers: the model's kind, the type it is saved under, and a few words about it. */
export type FoundImage = { kind: string; stored_type: string; what: string };

/**
 * The kinds of picture Create can carry on from. The five diagram types and charts have their own
 * ways of being read; every other kind of figure (a photograph, a table, an equation, ...) is
 * described, which is not automatic yet.
 */
export type FoundType = Extract<DiagramType, "flowchart" | "tree" | "bt" | "ll" | "circuit"> | "chart" | "described";

const DIRECT: Record<string, FoundType> = {
  circuit: "circuit",
  flowchart: "flowchart",
  tree: "tree",
  bt: "bt",
  ll: "ll",
  chart: "chart",
};

/** The type Create goes on with for a kind the model named. An unknown kind is described. */
export function foundTypeOf(kind: string): FoundType {
  return DIRECT[kind] ?? "described";
}

/** The picture types the model can look at (the server accepts no others). */
export const FINDABLE_MIME = ["image/png", "image/jpeg", "image/webp"];
export const FINDABLE_ACCEPT = FINDABLE_MIME.join(",");

/** Why this file cannot be looked at, in words for the person, or "" when it can. */
export function finderFileProblem(file: File): string {
  return FINDABLE_MIME.includes(file.type) ? "" : `${file.name} is not a PNG, JPEG or WebP picture. Choose one of those.`;
}

/**
 * Ask what kind of figure the picture is. `signal` stops waiting when the page is left. Rejects
 * with the server's own message, which is written for people ("choose the type yourself").
 */
export async function classifyImage(file: File, opts: { signal?: AbortSignal } = {}): Promise<FoundImage> {
  const form = new FormData();
  form.append("file", file);
  // Pressing the button is the agreement, every time; it is never remembered or assumed.
  form.append("allow_llm", "true");
  const job = await apiUpload<{ job_id: number }>("/jobs/classify-image", form);
  return pollJob<FoundImage>(job.job_id, opts);
}
