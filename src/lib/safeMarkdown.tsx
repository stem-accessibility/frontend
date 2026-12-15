import type { ReactNode } from "react";

/**
 * Markdown from other people (long descriptions, summaries) must not load pictures from other
 * websites: that lets whoever wrote the text show anyone who opens the page an unrelated or
 * inappropriate image, and tells that website who opened it. This replaces every Markdown image
 * with its alt text, so the words stay available to everyone, including screen reader users.
 */
export function SafeMarkdownImage({ alt }: { alt?: string }): ReactNode {
  const text = (alt ?? "").trim();
  return <span className="markdown-image-omitted">{text ? `[Image: ${text}]` : "[Image not shown]"}</span>;
}

/** Pass as the `components` prop of react-markdown or MDEditor.Markdown. */
export const safeMarkdownComponents = {
  img: ({ alt }: { alt?: string }) => <SafeMarkdownImage alt={alt} />,
};
