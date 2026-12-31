// src/features/charts/components/SaveBar.tsx
import type { ReactNode } from "react";

interface Props {
  /** The shared page's address once the chart is saved and shared, else null. */
  sharedUrl: string | null;
  /** Saved before: the button updates the same shared page. */
  saved: boolean;
  /** Something was changed after the last save. */
  changed: boolean;
  onSave: () => void;
  isSaving: boolean;
  disabled?: boolean;
  /** Shown above the button, for example why saving is not available. */
  note?: ReactNode;
}

export function SaveBar({ sharedUrl, saved, changed, onSave, isSaving, disabled, note }: Props) {
  const handleCopy = async () => {
    if (!sharedUrl) return;
    await navigator.clipboard.writeText(sharedUrl);
  };

  return (
    <section className="card" aria-labelledby="save-heading">
      <h2 id="save-heading">Save</h2>
      <p className="hint">
        Saves this data and its settings as a STEM image in your account, and gives you a link to its shared page.
        {saved ? " Saving again updates the same page." : ""}
      </p>

      {note}

      <button type="button" onClick={onSave} aria-disabled={disabled || isSaving || undefined}>
        {isSaving ? "Saving…" : saved ? "Update shared page" : "Save"}
      </button>
      {saved && changed && !isSaving && <span className="hint"> Changed since saved. Update shared page?</span>}

      {/* A status region, so a screen reader hears that the chart was saved. */}
      <div role="status" className="permalink-display">
        {saved && !changed && !isSaving && (
          <>
            <span>Saved. </span>
            {sharedUrl && (
              <>
                <a href={sharedUrl}>{sharedUrl}</a>{" "}
                <button type="button" onClick={handleCopy}>
                  Copy link
                </button>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
