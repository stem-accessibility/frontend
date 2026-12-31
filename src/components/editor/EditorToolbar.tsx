// .mode-tab styles for the Visual / Markdown switch live in this file.
import "../../pages/styles/DiagramUpload.css";
export type EditorMode = "visual" | "mermaid";
type Props = {
  /** The picture sits beside the diagram on wide screens; this button is for narrow ones. */
  hasImage: boolean;
  guest?: boolean;
  onViewImage: () => void;
  onSave: () => void;
  isSaving: boolean;
  disableSave?: boolean;

  isDirty: boolean;
  /** The page readers get: the shared page when shared, otherwise the owner's own view. Null until saved. */
  pagePath?: string | null;
  pageLabel?: string;
  editorMode: EditorMode;
  onEditorModeChange: (mode: EditorMode) => void;
};

export default function EditorToolbar({
  hasImage,
  guest = false,
  onViewImage,
  onSave,
  isSaving,
  disableSave,
  isDirty,
  pagePath = null,
  pageLabel = "Open shared page",
  editorMode,
  onEditorModeChange,
}: Props) {
  const saveLabel = isSaving ? "Saving…" : "Save";

  return (
    <div className="canvas-toolbar" role="region" aria-label="Canvas actions">
      <div className="canvas-toolbar__group">
        {!guest && (
        <button
          type="button"
          className="canvas-toolbar__btn canvas-toolbar__btn--narrow-only"
          onClick={onViewImage}
          disabled={!hasImage}
          aria-disabled={!hasImage}
        >
          View uploaded image
        </button>
        )}
      </div>

      <div className="canvas-toolbar__group" aria-label="Editor mode">
        <div className="editor-mode-toggle" role="tablist" aria-label="Editor mode">
          <button
            type="button"
            role="tab"
            aria-selected={editorMode === "visual"}
            className={
              editorMode === "visual"
                ? "canvas-toolbar__btn mode-tab mode-tab--active"
                : "canvas-toolbar__btn mode-tab"
            }
            onClick={() => onEditorModeChange("visual")}
          >
            Visual
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={editorMode === "mermaid"}
            className={
              editorMode === "mermaid"
                ? "canvas-toolbar__btn mode-tab mode-tab--active"
                : "canvas-toolbar__btn mode-tab"
            }
            onClick={() => onEditorModeChange("mermaid")}
          >
            Markdown
          </button>
        </div>
      </div>

      <div className="canvas-toolbar__spacer" />

      <div
        className="canvas-toolbar__group"
        style={{ display: "flex", gap: 10, alignItems: "center" }}
      >
        {pagePath && (
          <a className="canvas-toolbar__btn" href={pagePath} target="_blank" rel="noopener noreferrer">
            {pageLabel}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}

        <button
          type="button"
          className={
            isDirty
              ? "canvas-toolbar__btn canvas-toolbar__btn--primary canvas-toolbar__btn--dirty"
              : "canvas-toolbar__btn canvas-toolbar__btn--primary"
          }
          onClick={onSave}
          disabled={!!disableSave || isSaving}
        >
          {saveLabel}
        </button>
      </div>
    </div>
  );
}