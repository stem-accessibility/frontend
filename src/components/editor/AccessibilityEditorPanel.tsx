import { useEffect, useId, useState } from "react";
import LongDescriptionPanel from "../longdesc/LongDescriptionPanel";
import type {
  LongDescriptionSections,
  LongDescriptionSectionKey,
} from "../../types/longDescription";
import { logResearchEvent } from "../../lib/logResearchEvent";

type Props = {
  isOpen: boolean;

  title: string;
  onTitleChange: (next: string) => void;

  shortAlt: string;
  onShortAltChange: (next: string) => void;

  longDescriptionSections: LongDescriptionSections;
  onLongDescriptionSectionChange: (
    section: LongDescriptionSectionKey,
    nextText: string
  ) => void;
  onLongDescriptionSectionToggle: (
    section: LongDescriptionSectionKey,
    included: boolean
  ) => void;

  summaryStale: boolean;
  /** Rewrite the fields from the diagram itself (no AI; the same diagram gives the same text). */
  onRegenerate: () => void;

  /** True once the author has edited the field; it then stops following the diagram. */
  altEdited?: boolean;
  descEdited?: boolean;

};

export default function AccessibilityEditorModal({
  isOpen,
  title,
  onTitleChange,
  shortAlt,
  onShortAltChange,
  longDescriptionSections,
  onLongDescriptionSectionChange,
  onLongDescriptionSectionToggle,
  summaryStale,
  onRegenerate,
  altEdited,
  descEdited,
}: Props) {
  const id = useId();
  // Rewriting replaces what the person typed, so it asks first, and only when there is something to lose.
  const [confirming, setConfirming] = useState(false);
  const hasEdits = Boolean(altEdited || descEdited);

  useEffect(() => {
    if (!isOpen) return;
    logResearchEvent({
      event_type: "Summary_Viewed",
      editor_mode: "visual",
      success: true,
      event_data: {
        source_page: "AccessibilityEditorModal",
        view_mode: "inline",
      },
    });
  }, [isOpen]);

  if (!isOpen) return null;

  const rewrite = () => {
    logResearchEvent({
      event_type: "Regenerate_Summary_Clicked",
      editor_mode: "visual",
      success: true,
      event_data: {
        source_page: "AccessibilityEditorModal",
        generation_mode: "deterministic",
        replaces_edits: hasEdits,
      },
    });
    setConfirming(false);
    onRegenerate();
  };

  return (
    <div className="accessibility-inline">
      <div className="accessibility-modal-body">
        <div className="accessibility-modal-authoring">
          <p className="accessibility-modal-help">
            The alt text and long description are written from the diagram and follow it as you change it.
            Your edits stop that.
          </p>
          <div className="accessibility-modal-section__row">
            {confirming ? (
              <>
                <span id={`${id}-confirm`}>Replace your edits with the text from the diagram?</span>
                <button type="button" className="btn" aria-describedby={`${id}-confirm`} onClick={rewrite}>
                  Replace
                </button>
                <button type="button" className="btn btn--outline" onClick={() => setConfirming(false)}>
                  Keep mine
                </button>
              </>
            ) : (
              <button type="button" className="btn" onClick={() => (hasEdits ? setConfirming(true) : rewrite())}>
                Rewrite from the diagram
              </button>
            )}
          </div>

          <div className="accessibility-modal-section">
            <label className="accessibility-modal-section__title" htmlFor={`${id}-title`}>
              Title
            </label>
            <input
              id={`${id}-title`}
              type="text"
              className="alt-text-editor"
              value={title}
              onChange={(e) => {
                const next = e.target.value;
                onTitleChange(next);
                logResearchEvent({
                  event_type: "Flowchart_Renamed",
                  editor_mode: "visual",
                  success: true,
                  event_data: { source_page: "AccessibilityEditorModal", new_title: next },
                });
              }}
            />
          </div>

          <div className="accessibility-modal-section">
            <label className="accessibility-modal-section__title" htmlFor={`${id}-alt`}>
              Alt text
            </label>
            {summaryStale && (
              <p className="accessibility-field-status" role="status">
                The diagram changed since this was written.
              </p>
            )}
            <textarea
              id={`${id}-alt`}
              className="alt-text-editor"
              value={shortAlt}
              onChange={(e) => {
                const next = e.target.value;
                onShortAltChange(next);
                logResearchEvent({
                  event_type: "Short_Alt_Edited",
                  editor_mode: "visual",
                  success: true,
                  event_data: { source_page: "AccessibilityEditorModal", new_length: next.length },
                });
              }}
              rows={4}
              placeholder="Example: A binary tree with 7 nodes. The root is 8."
            />
          </div>

          <div className="accessibility-modal-section accessibility-modal-section--longdesc">
            <p className="accessibility-modal-help">
              Write math between dollar signs, for example <code>$a^2 + b^2 = c^2$</code>.
            </p>
            <LongDescriptionPanel
              sections={longDescriptionSections}
              onSectionChange={onLongDescriptionSectionChange}
              onSectionToggle={onLongDescriptionSectionToggle}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
