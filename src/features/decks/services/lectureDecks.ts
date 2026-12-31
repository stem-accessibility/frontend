// Talking to the backend's lecture deck routes (see the backend's docs/lecture-decks.md).
//
// A TA adds a lecture's slides, finds the circuits on them (one job per slide), fixes the boxes,
// reads each box (one job per box), reviews and confirms each circuit as its own STEM image, and
// shares one page with students. Only the owner can use these routes, except the student page.

import { ApiError, apiFetch, apiUpload, publicFetch } from "../../../lib/api";
import type { Sharing } from "../../../lib/sharing";
import type { CircuitResult } from "../../circuits/circuit";
import type { FlowchartData } from "../../../types/types";
import { pollJob } from "../../circuits/circuits";

export type DeckStage = "finding" | "boxes" | "review" | "overview";
export type SlideStatus = "new" | "finding" | "found" | "confirmed" | "error";
export type DiagramStatus = "draft" | "processing" | "done" | "error" | "confirmed";
/** [x0, y0, x1, y1] in 0 to 1000 slide coordinates, top left to bottom right. */
export type Box = [number, number, number, number];

export type DeckRegion = { box: Box; in_scope: boolean; kind: string; diagram_type?: string; what: string; context?: string };

export type DeckSlide = {
  page: number;
  width: number;
  height: number;
  status: SlideStatus;
  detect_error: string | null;
  regions: DeckRegion[] | null;
  image_endpoint: string;
};

export type DeckDiagram = {
  diagram_id: string;
  page: number;
  /** The figure kind: circuit, flowchart, ..., photograph, decorative. */
  kind: string;
  /** Set aside: decorative when found, or skipped by the person. Not read, confirmed or shown to students. */
  skipped: boolean;
  what: string | null;
  context: string | null;
  box: Box;
  origin: "found" | "drawn";
  status: DiagramStatus;
  reviewed: boolean;
  attempts: number;
  attempts_left: number;
  error: string | null;
  flowchart_id: string | null;
  has_crop: boolean;
  /** The slide changed after this box was read. */
  stale: boolean;
  title: string | null;
  short_alt: string | null;
  has_result: boolean;
  /** Words the model drafted while it looked at the whole slide. A starting point, not saved words. */
  draft_short_alt?: string | null;
  draft_summary?: string | null;
};

/** What reading a box gave, plus the TA's corrections. */
export type DiagramResult = Partial<CircuitResult> & {
  json_data?: FlowchartData;
  /** A chart read: the reader's own cautions, and whether the numbers were estimated from the picture. */
  warnings?: string[];
  values_are_estimated?: boolean;
};

export type DeckDiagramDetail = DeckDiagram & { result: DiagramResult | null };

export type DeckCheck = {
  status: "not_linked" | "changed" | "unchanged" | "unreachable";
  changed_slides?: number[];
  slide_count?: { then: number; now: number };
  checked_at?: string;
  message?: string;
};

export type LectureDeck = {
  deck_id: string;
  title: string;
  source_kind: "upload" | "link";
  source_url: string | null;
  source_name: string | null;
  stage: DeckStage;
  error: string | null;
  sharing: Sharing;
  public_slug: string | null;
  image_public: boolean;
  has_pending_resync: boolean;
  created_at: string | null;
  updated_at: string | null;
  counts: { slides: number; diagrams: number; skipped: number; read: number; confirmed: number };
};

export type LectureDeckDetail = LectureDeck & {
  slides: DeckSlide[];
  diagrams: DeckDiagram[];
  check?: DeckCheck | null;
};

export type ResyncSuggestion = {
  old: number;
  new: number | null;
  changed: boolean;
  match: "exact" | "similar" | "none" | string;
};

export type ResyncPlan = { slides: number; suggestions: ResyncSuggestion[]; unchanged: boolean };

export type PublicDeck = {
  title: string;
  slides: number;
  updated_at: string | null;
  diagrams: {
    diagram_id: string;
    page: number;
    kind: string;
    title: string | null;
    short_alt: string | null;
    public_slug: string;
    image_endpoint: string | null;
  }[];
};

/** Largest PDF the backend takes by default (DECK_MAX_BYTES). */
export const MAX_DECK_BYTES = 20 * 1024 * 1024;

const deckPath = (deckId: string) => `/lecture-decks/${encodeURIComponent(deckId)}`;
const diagramPath = (deckId: string, diagramId: string) =>
  `${deckPath(deckId)}/diagrams/${encodeURIComponent(diagramId)}`;

/** Why a file can't be used as a deck, or null. */
export function checkDeckFile(file: File | null): string | null {
  if (!file) return "Choose a PDF of the slides.";
  if (file.size === 0) return `${file.name} is empty.`;
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return `${file.name} is not a PDF. Export or download the slides as a PDF first.`;
  }
  if (file.size > MAX_DECK_BYTES) return `${file.name} is over 20 MB. Split the deck or make the PDF smaller.`;
  return null;
}

/** Why a link can't be used, or null. Google Slides, Drive and Dropbox share links work. */
export function checkDeckLink(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return "Paste a link to the slides.";
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:" && u.protocol !== "http:") return "The link must start with https://.";
  } catch {
    return "That isn't a full link. Copy it from the address bar or the Share button, starting with https://.";
  }
  return null;
}

export function listDecks(): Promise<LectureDeck[]> {
  return apiFetch<LectureDeck[]>("/lecture-decks");
}

export function createDeckFromFile(file: File, title: string): Promise<LectureDeckDetail> {
  const form = new FormData();
  form.append("file", file);
  if (title.trim()) form.append("title", title.trim());
  return apiUpload<LectureDeckDetail>("/lecture-decks", form);
}

export function createDeckFromLink(url: string, title: string): Promise<LectureDeckDetail> {
  return apiFetch<LectureDeckDetail>("/lecture-decks", {
    method: "POST",
    json: { url: url.trim(), ...(title.trim() ? { title: title.trim() } : {}) },
  });
}

export function getDeck(deckId: string): Promise<LectureDeckDetail> {
  return apiFetch<LectureDeckDetail>(deckPath(deckId));
}

export function updateDeck(deckId: string, patch: { title?: string; stage?: DeckStage }): Promise<LectureDeck> {
  return apiFetch<LectureDeck>(deckPath(deckId), { method: "PATCH", json: patch });
}

export function deleteDeck(deckId: string): Promise<{ deleted: boolean; diagrams_kept_private: number }> {
  return apiFetch(deckPath(deckId), { method: "DELETE" });
}

export async function slideImage(deckId: string, page: number): Promise<string> {
  const r = await apiFetch<{ image_data_url: string }>(`${deckPath(deckId)}/slides/${page}/image`);
  return r.image_data_url;
}

export async function diagramImage(deckId: string, diagramId: string): Promise<string> {
  const r = await apiFetch<{ image_data_url: string }>(`${diagramPath(deckId, diagramId)}/image`);
  return r.image_data_url;
}

/** Find the circuits on one slide. Resolves when the job is done, with how many boxes it added. */
export async function findCircuits(deckId: string, page: number, opts: { signal?: AbortSignal } = {}) {
  const job = await apiFetch<{ job_id: number }>(`${deckPath(deckId)}/slides/${page}/detect`, { method: "POST" });
  return pollJob<{ page: number; found: number; skipped: number; regions: DeckRegion[] }>(job.job_id, opts);
}

export function saveBoxes(
  deckId: string,
  page: number,
  boxes: { diagram_id?: string; box: Box; kind?: string; skipped?: boolean }[],
  confirm = false
): Promise<{ page: number; status: SlideStatus; diagrams: DeckDiagram[] }> {
  return apiFetch(`${deckPath(deckId)}/slides/${page}/boxes`, {
    method: "PUT",
    json: { boxes, ...(confirm ? { confirm: true } : {}) },
  });
}

export function getDiagram(deckId: string, diagramId: string): Promise<DeckDiagramDetail> {
  return apiFetch<DeckDiagramDetail>(diagramPath(deckId, diagramId));
}

/** Read the circuit in one box. Resolves when the job is done. */
export async function readBox(deckId: string, diagramId: string, opts: { signal?: AbortSignal } = {}) {
  const job = await apiFetch<{ job_id: number }>(`${diagramPath(deckId, diagramId)}/process`, { method: "POST" });
  return pollJob<{ diagram_id: string; title?: string; dropped?: boolean }>(job.job_id, opts);
}

/** Make a box's picture now if it has none (no model). */
export function cropBox(deckId: string, diagramId: string): Promise<DeckDiagram> {
  return apiFetch<DeckDiagram>(`${diagramPath(deckId, diagramId)}/crop`, { method: "POST" });
}

/** The model's words for one box. Nothing is saved: the TA keeps, edits or ignores them. */
export async function describeBox(deckId: string, diagramId: string, opts: { signal?: AbortSignal } = {}) {
  const job = await apiFetch<{ job_id: number }>(`${diagramPath(deckId, diagramId)}/describe`, {
    method: "POST",
    ...(opts.signal ? { signal: opts.signal } : {}),
  });
  const done = await pollJob<{ diagram_id: string; short_alt?: string; summary?: string; dropped?: boolean }>(
    job.job_id,
    opts
  );
  if (done.dropped || !done.short_alt) throw new Error("The box changed while the description was being written. Try again.");
  return { short_alt: done.short_alt, summary: done.summary ?? "" };
}

export function updateDiagram(
  deckId: string,
  diagramId: string,
  patch: { reviewed?: boolean; title?: string; short_alt?: string; summary?: string; json_data?: unknown }
): Promise<DeckDiagramDetail> {
  return apiFetch<DeckDiagramDetail>(diagramPath(deckId, diagramId), { method: "PATCH", json: patch });
}

export type ConfirmResult = { diagram: DeckDiagram; flowchart_id: string; created: boolean };

/** Save a reviewed circuit as its own STEM image. */
export function confirmDiagram(deckId: string, diagramId: string): Promise<ConfirmResult> {
  return apiFetch<ConfirmResult>(`${diagramPath(deckId, diagramId)}/confirm`, { method: "POST" });
}

/** What a refused confirm says is missing (circuit, short_alt, summary), or null. */
export function missingParts(e: unknown): string[] | null {
  if (e instanceof ApiError && e.status === 409) {
    const p = e.payload as { missing?: unknown } | null;
    if (Array.isArray(p?.missing)) return p.missing.filter((m): m is string => typeof m === "string");
  }
  return null;
}

export function shareDeck(deckId: string, sharing: Sharing, imagePublic?: boolean): Promise<LectureDeck> {
  return apiFetch<LectureDeck>(`${deckPath(deckId)}/sharing`, {
    method: "PUT",
    json: { sharing, ...(imagePublic === undefined ? {} : { image_public: imagePublic }) },
  });
}

export function checkDeck(deckId: string, force = false): Promise<DeckCheck> {
  return apiFetch<DeckCheck>(`${deckPath(deckId)}/check${force ? "?force=1" : ""}`);
}

/** Pull the new version of the slides: an uploaded PDF, or the deck's link when file is null. */
export function prepareResync(deckId: string, file: File | null): Promise<ResyncPlan> {
  const form = new FormData();
  if (file) form.append("file", file);
  return apiUpload<ResyncPlan>(`${deckPath(deckId)}/resync`, form);
}

export function cancelResync(deckId: string): Promise<{ discarded: boolean }> {
  return apiFetch(`${deckPath(deckId)}/resync`, { method: "DELETE" });
}

export function applyResync(
  deckId: string,
  mapping: ResyncSuggestion[],
  findOn: number[] = []
): Promise<LectureDeckDetail & { find_on: number[] }> {
  return apiFetch(`${deckPath(deckId)}/resync/apply`, {
    method: "POST",
    json: { mapping: mapping.map(({ old, new: n, changed }) => ({ old, new: n, changed })), find_on: findOn },
  });
}

export function getPublicDeck(slug: string): Promise<PublicDeck> {
  return publicFetch<PublicDeck>(`/d/${encodeURIComponent(slug)}`);
}

/**
 * Run `work` on each item, at most `limit` at a time, in order of starting. Resolves when all
 * have settled; a failure of one doesn't stop the others (each reports through `work`).
 */
export async function runLimited<T>(
  items: T[],
  limit: number,
  work: (item: T) => Promise<void>,
  signal?: AbortSignal
): Promise<void> {
  let next = 0;
  const lanes = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    while (next < items.length && !signal?.aborted) {
      const item = items[next++];
      try {
        await work(item);
      } catch {
        /* `work` reports its own failures */
      }
    }
  });
  await Promise.all(lanes);
}

/**
 * One queue for work that must not run more than `limit` at a time, wherever it is started from:
 * `run(work)` waits for a free place, then runs `work`.
 */
export function createLimiter(limit: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async function run<R>(work: () => Promise<R>): Promise<R> {
    // A finished run hands its place straight to the next one waiting, so no newcomer slips in.
    if (active >= limit) await new Promise<void>((resolve) => waiting.push(resolve));
    else active += 1;
    try {
      return await work();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active -= 1;
    }
  };
}

/** "Slide 3" or "Slides 2, 5 and 7". */
export function slideList(pages: number[]): string {
  if (pages.length === 0) return "No slides";
  if (pages.length === 1) return `Slide ${pages[0]}`;
  return `Slides ${pages.slice(0, -1).join(", ")} and ${pages[pages.length - 1]}`;
}

/** The plain words for a refused confirm's missing parts. */
export const MISSING_LABEL: Record<string, string> = {
  circuit: "the circuit (read the box, or enter the netlist by hand)",
  diagram: "the shapes and links (read the box first)",
  data: "the chart's data (read the box first)",
  short_alt: "the alt text",
  summary: "the long description",
};
