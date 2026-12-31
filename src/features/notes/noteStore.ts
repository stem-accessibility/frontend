// Getting a student's notes for a figure outside the notes panel, for example to put them in a download.
import { apiFetch } from "../../lib/api";
import { readLocalNotes, type StudentNoteItem } from "./StudentNotesPanel";

/**
 * The notes for the shared figure at `slug`: the ones on the account when signed in (these include notes on the
 * student's own copies), the ones kept in this browser when not. `failed` is true when the account's notes could
 * not be read, so a download can say so instead of quietly leaving them out.
 */
export async function loadFigureNotes(slug: string, signedIn: boolean): Promise<{ notes: StudentNoteItem[]; failed: boolean }> {
  if (!signedIn) return { notes: readLocalNotes(slug), failed: false };
  try {
    const res = await apiFetch<{ notes: StudentNoteItem[] }>(`/p/${encodeURIComponent(slug)}/notes`);
    return { notes: res.notes ?? [], failed: false };
  } catch {
    return { notes: [], failed: true };
  }
}
