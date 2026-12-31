import React, { useState } from "react";
import { Link } from "react-router-dom";

type Props = {
  shortAlt?: string | null;
  /** Editor route for this diagram, shown to its owner when there is no alt text yet. */
  editPath?: string;
};

/** The short alt text on its own, ready to copy into a document or web page. */
const AltTextView: React.FC<Props> = ({ shortAlt, editPath }) => {
  const [copied, setCopied] = useState(false);
  const text = (shortAlt ?? "").trim();

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <section aria-labelledby="alt-text-heading">
      <h2 id="alt-text-heading">Alt text</h2>
      {text ? (
        <>
          <p id="alt-text-value" style={{ maxWidth: "70ch" }}>
            {text}
          </p>
          <button type="button" className="btn" onClick={copy}>
            Copy alt text
          </button>
          <span role="status" style={{ marginLeft: 8 }}>
            {copied ? "Copied" : ""}
          </span>
        </>
      ) : (
        <p>
          {editPath ? (
            <>
              No alt text yet. <Link to={editPath}>Open it in the editor</Link> to write it.
            </>
          ) : (
            "The owner has not written alt text for this STEM image."
          )}
        </p>
      )}
    </section>
  );
};

export default AltTextView;
