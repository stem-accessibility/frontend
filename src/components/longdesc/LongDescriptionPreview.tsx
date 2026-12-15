import ReactMarkdown from "react-markdown";
import { safeMarkdownComponents } from "../../lib/safeMarkdown";

type Props = {
  markdown: string;
};

export default function LongDescriptionPreview({ markdown }: Props) {
  const hasContent = markdown.trim().length > 0;

  return (
    <div
      className="long-description-preview"
      aria-label="Long description preview"
    >
      {hasContent ? (
        <ReactMarkdown components={safeMarkdownComponents}>{markdown}</ReactMarkdown>
      ) : (
        <p className="long-description-preview__empty">
          Your final long description will appear here as you fill in the
          sections.
        </p>
      )}
    </div>
  );
}