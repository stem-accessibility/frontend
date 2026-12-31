import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthProvider";
import { apiFetch } from "../../lib/api";
import { downloadTextFile, fileNameBase } from "../../components/exports/export-utils";
import type { FlowchartData } from "../../types/types";
import { extractNoteTargets } from "./noteTargets";
import "./StudentNotesPanel.css";

export type StudentNoteItem = {
  note_id: string;
  target_key: string | null;
  target_label: string | null;
  body: string;
  created_at?: string | null;
  updated_at?: string | null;
};

type Props = {
  /** A shared figure, by its link. */
  publicSlug?: string;
  /** Or a figure the student owns (their copy), which has no link. Its notes include the original's. */
  flowchartId?: string;
  title?: string | null;
  diagramType?: string | null;
  data: FlowchartData;
};

export function localStorageKey(slug: string) {
  return `stem-access:notes:${slug}`;
}

export function readLocalNotes(slug: string): StudentNoteItem[] {
  try {
    const raw = localStorage.getItem(localStorageKey(slug));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalNotes(slug: string, notes: StudentNoteItem[]) {
  try {
    localStorage.setItem(localStorageKey(slug), JSON.stringify(notes));
  } catch {
    /* ignore storage quota failures */
  }
}

function formatNotesMarkdown(title: string | null | undefined, notes: StudentNoteItem[]): string {
  const heading = (title ?? "").trim() || "Figure";
  const lines = [`# Study notes: ${heading}`, ""];
  for (const n of notes) {
    const scope = n.target_label ? `**${n.target_label}**` : "**Whole figure**";
    lines.push(`- ${scope}: ${n.body}`);
  }
  return lines.join("\n") + "\n";
}

const StudentNotesPanel: React.FC<Props> = ({ publicSlug: slugProp, flowchartId, title, diagramType, data }) => {
  const id = useId();
  // Where this figure's notes live on the server, and the key for notes kept in this browser (signed out).
  const publicSlug = slugProp ?? `figure:${flowchartId ?? ""}`;
  const notesBase = flowchartId && !slugProp ? `/flowcharts/${encodeURIComponent(flowchartId)}/notes` : `/p/${encodeURIComponent(slugProp ?? "")}/notes`;
  const location = useLocation();
  const { user, isLoading: authLoading } = useAuth();
  const targets = useMemo(() => extractNoteTargets(diagramType, data), [diagramType, data]);

  const [notes, setNotes] = useState<StudentNoteItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [body, setBody] = useState("");
  const [targetKey, setTargetKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const editButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    if (!user) {
      setNotes(readLocalNotes(publicSlug));
      return;
    }

    const loadAndSync = async () => {
      setLoading(true);
      setError("");
      try {
        const res = await apiFetch<{ notes: StudentNoteItem[] }>(notesBase);
        let serverNotes = Array.isArray(res?.notes) ? res.notes : [];

        // Upload any notes saved locally before signing in.
        const pendingLocal = readLocalNotes(publicSlug);
        if (pendingLocal.length > 0) {
          const remainingLocal: StudentNoteItem[] = [];
          const uploaded: StudentNoteItem[] = [];
          for (const localNote of pendingLocal) {
            try {
              const created = await apiFetch<StudentNoteItem>(notesBase, {
                method: "POST",
                json: {
                  body: localNote.body,
                  target_key: localNote.target_key,
                  target_label: localNote.target_label,
                },
              });
              uploaded.push(created);
            } catch {
              remainingLocal.push(localNote);
            }
          }
          if (remainingLocal.length === 0) {
            try {
              localStorage.removeItem(localStorageKey(publicSlug));
            } catch {
              /* ignore storage errors */
            }
          } else {
            writeLocalNotes(publicSlug, remainingLocal);
          }
          if (!cancelled) {
            serverNotes = [...serverNotes, ...uploaded];
            if (remainingLocal.length > 0) {
              setError(
                `Could not sync ${remainingLocal.length} local ${remainingLocal.length === 1 ? "note" : "notes"} to your account. They are still kept in this browser.`
              );
            } else if (uploaded.length > 0) {
              setStatus(`Synced ${uploaded.length} local ${uploaded.length === 1 ? "note" : "notes"} to your account.`);
            }
          }
        }

        if (!cancelled) setNotes(serverNotes);
      } catch {
        if (!cancelled) setError("Could not load your saved notes.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadAndSync();

    return () => {
      cancelled = true;
    };
  }, [publicSlug, notesBase, user, authLoading]);

  const announce = (msg: string) => {
    setError("");
    setStatus(msg);
  };

  const fail = (msg: string) => {
    setStatus("");
    setError(msg);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed) {
      fail("Write a note before saving.");
      textareaRef.current?.focus();
      return;
    }

    const chosenTarget = targets.find((t) => t.key === targetKey) ?? null;
    setSaving(true);
    setError("");

    try {
      if (user) {
        const created = await apiFetch<StudentNoteItem>(notesBase, {
          method: "POST",
          json: {
            body: trimmed,
            target_key: chosenTarget?.key ?? null,
            target_label: chosenTarget?.label ?? null,
          },
        });
        setNotes((prev) => [...prev, created]);
      } else {
        const created: StudentNoteItem = {
          note_id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          target_key: chosenTarget?.key ?? null,
          target_label: chosenTarget?.label ?? null,
          body: trimmed,
          created_at: new Date().toISOString(),
        };
        setNotes((prev) => {
          const next = [...prev, created];
          writeLocalNotes(publicSlug, next);
          return next;
        });
      }
      setBody("");
      setTargetKey("");
      announce("Note saved.");
    } catch (err: any) {
      fail(err?.message || "Could not save note.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (noteId: string) => {
    const trimmed = editBody.trim();
    if (!trimmed) {
      fail("Write a note before saving.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (user) {
        const updated = await apiFetch<StudentNoteItem>(
          `${notesBase}/${encodeURIComponent(noteId)}`,
          {
            method: "PUT",
            json: { body: trimmed },
          }
        );
        setNotes((prev) => prev.map((n) => (n.note_id === noteId ? updated : n)));
      } else {
        setNotes((prev) => {
          const next = prev.map((n) =>
            n.note_id === noteId ? { ...n, body: trimmed, updated_at: new Date().toISOString() } : n
          );
          writeLocalNotes(publicSlug, next);
          return next;
        });
      }
      setEditingId(null);
      setEditBody("");
      announce("Note updated.");
    } catch (err: any) {
      fail(err?.message || "Could not update note.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (noteId: string) => {
    setError("");
    const idx = notes.findIndex((n) => n.note_id === noteId);
    const nextNotes = notes.filter((n) => n.note_id !== noteId);
    const nextFocusId =
      nextNotes.length > 0 ? nextNotes[Math.min(idx, nextNotes.length - 1)]?.note_id : null;

    try {
      if (user) {
        await apiFetch(`${notesBase}/${encodeURIComponent(noteId)}`, {
          method: "DELETE",
        });
        setNotes(nextNotes);
      } else {
        setNotes(nextNotes);
        writeLocalNotes(publicSlug, nextNotes);
      }
      if (editingId === noteId) {
        setEditingId(null);
        setEditBody("");
      }
      announce("Note deleted.");

      // Move focus cleanly so keyboard and screen-reader users don't lose their place.
      setTimeout(() => {
        if (nextFocusId) {
          editButtonRefs.current.get(nextFocusId)?.focus();
        } else {
          textareaRef.current?.focus();
        }
      }, 0);
    } catch (err: any) {
      fail(err?.message || "Could not delete note.");
    }
  };

  const handleDownloadNotes = () => {
    const filename = `${fileNameBase(title)}-notes.md`;
    downloadTextFile(filename, formatNotesMarkdown(title, notes), "text/markdown;charset=utf-8");
    announce(`Downloaded notes (${filename}).`);
  };

  const headingId = `${id}-heading`;
  const targetId = `${id}-target`;
  const bodyId = `${id}-body`;

  return (
    <section className="student-notes" aria-labelledby={headingId}>
      <div className="student-notes__header">
        <h2 id={headingId}>My study notes</h2>
        {notes.length > 0 && (
          <button type="button" className="btn btn--outline" onClick={handleDownloadNotes}>
            Download notes (.md)
          </button>
        )}
      </div>

      <p className="student-notes__hint">
        {user ? (
          "Private to your account. Other visitors cannot see your notes."
        ) : (
          <>
            Saved only in this browser.{" "}
            <Link
              to={`/login?next=${encodeURIComponent(location.pathname)}`}
              style={{ textDecoration: "underline" }}
            >
              Sign in
            </Link>{" "}
            to sync notes to your account.
          </>
        )}
      </p>

      <form className="student-notes__form" onSubmit={handleAdd}>
        {targets.length > 0 && (
          <div className="student-notes__field">
            <label htmlFor={targetId}>Attach note to (optional)</label>
            <select
              id={targetId}
              value={targetKey}
              onChange={(e) => setTargetKey(e.target.value)}
            >
              <option value="">Whole figure</option>
              {targets.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="student-notes__field">
          <label htmlFor={bodyId}>Add a note</label>
          <textarea
            ref={textareaRef}
            id={bodyId}
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a study note, reminder, or question about this figure…"
          />
        </div>

        <div className="student-notes__actions">
          <button type="submit" className="btn btn--outline" disabled={saving}>
            {saving ? "Saving…" : "Save note"}
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="student-notes__error">
          {error}
        </p>
      )}
      <p role="status" className="student-notes__status">
        {status}
      </p>

      {loading ? (
        <p role="status">Loading notes…</p>
      ) : notes.length === 0 ? (
        <p className="student-notes__hint">No notes yet.</p>
      ) : (
        <ul className="student-notes__list">
          {notes.map((note, index) => {
            const isEditing = editingId === note.note_id;
            const editInputId = `${id}-edit-${note.note_id}`;
            const scopeText = note.target_label ? `about ${note.target_label}` : "for whole figure";
            const snippet = note.body.length > 40 ? `${note.body.slice(0, 40)}…` : note.body;
            const noteDescriptor = `note ${index + 1} ${scopeText}: ${snippet}`;
            return (
              <li key={note.note_id} className="student-notes__item">
                <p className="student-notes__meta">
                  {note.target_label ? `About ${note.target_label}` : "Whole figure"}
                </p>
                {isEditing ? (
                  <div className="student-notes__form">
                    <div className="student-notes__field">
                      <label htmlFor={editInputId}>Edit {noteDescriptor}</label>
                      <textarea
                        id={editInputId}
                        rows={3}
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                      />
                    </div>
                    <div className="student-notes__actions">
                      <button
                        type="button"
                        className="btn btn--outline"
                        disabled={saving}
                        onClick={() => handleUpdate(note.note_id)}
                      >
                        Save changes
                      </button>
                      <button
                        type="button"
                        className="btn btn--outline"
                        onClick={() => {
                          setEditingId(null);
                          setEditBody("");
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="student-notes__body">{note.body}</p>
                    <div className="student-notes__actions">
                      <button
                        ref={(el) => {
                          if (el) editButtonRefs.current.set(note.note_id, el);
                          else editButtonRefs.current.delete(note.note_id);
                        }}
                        type="button"
                        className="btn btn--outline"
                        aria-label={`Edit ${noteDescriptor}`}
                        onClick={() => {
                          setEditingId(note.note_id);
                          setEditBody(note.body);
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn--outline"
                        aria-label={`Delete ${noteDescriptor}`}
                        onClick={() => handleDelete(note.note_id)}
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default StudentNotesPanel;
