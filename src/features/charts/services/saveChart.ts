// Saving a chart as a figure (a `flowchart` row of type "chart"): the first Save creates it, later
// Saves update the same row. The old `charts` table is no longer written.
import { apiFetch } from "../../../lib/api";
import type { Sharing } from "../../../lib/sharing";
import type { ParsedDataset, SonificationConfig } from "../../../types/types";

export type SavedChartRow = {
  flowchart_id: string;
  is_published?: boolean;
  public_slug?: string | null;
  sharing?: Sharing;
};

type Body = { dataset: ParsedDataset; config: SonificationConfig; title?: string };

export function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read the image."));
    reader.readAsDataURL(file);
  });
}

/** Create the figure. The picture goes along only when the person chose to keep it. */
export async function createChart(
  o: Body & { sharing: Sharing; picture: File | null; imagePublic: boolean }
): Promise<SavedChartRow> {
  const image = o.picture ? await readAsDataUrl(o.picture) : null;
  return apiFetch<SavedChartRow>("/flowcharts", {
    method: "POST",
    json: {
      json_data: { dataset: o.dataset, config: o.config },
      title: o.title,
      flowchart_type: "chart",
      sharing: o.sharing,
      image_public: !!image && o.imagePublic && o.sharing !== "private",
      ...(image ? { image_data_url: image, image_mime: o.picture?.type || "image/png" } : {}),
    },
  });
}

/** Update the data, settings and title of a chart already saved. Who can see it and its picture stay as they are. */
export async function updateChart(id: string, o: Body): Promise<SavedChartRow> {
  return apiFetch<SavedChartRow>(`/flowcharts/${encodeURIComponent(id)}`, {
    method: "PUT",
    json: { json_data: { dataset: o.dataset, config: o.config }, title: o.title ?? "" },
  });
}

/** A saved chart, for editing. */
export type LoadedChart = SavedChartRow & {
  title?: string | null;
  flowchart_type?: string | null;
  has_image?: boolean;
  image_public?: boolean;
  /** Set on a student's copy of a shared figure: the link of the figure it was copied from. */
  cloned_from_slug?: string | null;
  json_data?: { dataset?: ParsedDataset; config?: SonificationConfig } | null;
};
export function loadChart(id: string): Promise<LoadedChart> {
  return apiFetch<LoadedChart>(`/get/${encodeURIComponent(id)}`);
}

/** Change who can see a saved chart, and whether its kept picture is shown on the shared page. */
export function setChartSharing(id: string, next: { sharing: Sharing; imagePublic: boolean }) {
  return apiFetch<{ sharing: Sharing; image_public: boolean; is_published: boolean; public_slug: string | null }>(
    `/flowcharts/${encodeURIComponent(id)}/sharing`,
    { method: "PUT", json: { sharing: next.sharing, image_public: next.imagePublic } }
  );
}

/** The server's own message, without the "400 BAD REQUEST:" prefix. */
export function saveProblem(e: unknown): string {
  const raw = e instanceof Error ? e.message : "";
  return raw.replace(/^\d{3}[^:]*:\s*/, "") || "Something went wrong saving the chart.";
}
